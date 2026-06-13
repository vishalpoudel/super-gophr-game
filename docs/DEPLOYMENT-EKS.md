# Deploying to AWS EKS (primary)

End-to-end production deployment of Super Gopher Bros to Amazon EKS: provision the
platform with Terraform, push images to ECR, install the in-cluster operators, and
apply the Kubernetes manifests. All values are consistent with
[`CONTRACT.md`](CONTRACT.md).

## Prerequisites

Install and configure:

- **AWS CLI v2** — `aws configure` with credentials that can create VPC/EKS/ECR/IAM
  (and RDS/MSK if you enable them).
- **kubectl** (matching the cluster version, ~1.31).
- **Helm 3** (for Strimzi and the AWS Load Balancer Controller).
- **Terraform >= 1.9**.
- **Docker** (with buildx) to build and push images.
- **eksctl** (optional; convenient for the IAM service account in the LB
  Controller step).

Set a couple of shell vars used throughout:

```bash
export AWS_REGION=us-east-1
export CLUSTER_NAME=super-gopher-bros
```

## 1. Provision the platform (Terraform)

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # adjust region, sizing, toggles
terraform init
terraform plan
terraform apply
```

This creates the VPC, EKS cluster + managed node group, the EBS CSI driver and
Metrics Server addons, and one ECR repo per service. Optionally (toggled off by
default) an RDS PostgreSQL instance and an MSK Kafka cluster.

Capture useful outputs:

```bash
terraform output configure_kubectl     # kubeconfig command
terraform output ecr_registry          # <acct>.dkr.ecr.<region>.amazonaws.com
terraform output ecr_repository_urls
# If enabled:
terraform output rds_endpoint
terraform output msk_bootstrap_brokers
```

Point kubectl at the new cluster:

```bash
aws eks update-kubeconfig --region "$AWS_REGION" --name "$CLUSTER_NAME"
kubectl get nodes
```

## 2. Build and push images to ECR

```bash
export ECR_REGISTRY=$(terraform -chdir=infra/terraform output -raw ecr_registry)

# Authenticate Docker to ECR
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY"

# Build, tag and push every image. Frontend lives under frontend/, the rest
# under services/<name>/. Run from the repo root.
SERVICES="api-gateway auth-service game-session-service scoring-service notification-service profile-service leaderboard-service"

for svc in $SERVICES; do
  docker build -t "$ECR_REGISTRY/super-gopher-bros/$svc:latest" "services/$svc"
  docker push "$ECR_REGISTRY/super-gopher-bros/$svc:latest"
done

# Frontend
docker build -t "$ECR_REGISTRY/super-gopher-bros/frontend:latest" frontend
docker push "$ECR_REGISTRY/super-gopher-bros/frontend:latest"
```

> Tip: tag with an immutable version (e.g. `:v1.0.0` or the git SHA) for real
> releases and set it via the kustomization `images:` block instead of `:latest`.

## 3. Install in-cluster prerequisites

### 3a. Strimzi (Kafka operator) — KRaft mode

```bash
kubectl create namespace super-gopher-bros 2>/dev/null || true

helm repo add strimzi https://strimzi.io/charts/
helm repo update
helm install strimzi-operator strimzi/strimzi-kafka-operator \
  --namespace super-gopher-bros \
  --set featureGates=+UseKRaft
```

(Alternatively, skip Strimzi entirely and use **Amazon MSK** — set
`enable_msk=true` in Terraform and put the MSK bootstrap brokers into
`KAFKA_BROKERS` in `infra/k8s/01-config.yaml`.)

### 3b. AWS Load Balancer Controller (for the ALB Ingress)

Create the IAM policy + IRSA service account, then install via Helm. Using eksctl
for the service account is the simplest path:

```bash
# IAM policy (download the official policy JSON once)
curl -fsSL -o iam-policy.json \
  https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/main/docs/install/iam_policy.json
aws iam create-policy --policy-name AWSLoadBalancerControllerIAMPolicy \
  --policy-document file://iam-policy.json

ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
eksctl utils associate-iam-oidc-provider --cluster "$CLUSTER_NAME" --approve
eksctl create iamserviceaccount \
  --cluster "$CLUSTER_NAME" --namespace kube-system \
  --name aws-load-balancer-controller \
  --attach-policy-arn arn:aws:iam::$ACCOUNT_ID:policy/AWSLoadBalancerControllerIAMPolicy \
  --approve

helm repo add eks https://aws.github.io/eks-charts
helm repo update
helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  --namespace kube-system \
  --set clusterName="$CLUSTER_NAME" \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller
```

> The EBS CSI driver and Metrics Server are already installed as EKS addons by
> Terraform, so the `gp3` StorageClass and HPA work out of the box.

## 4. Configure secrets and registry

Before applying, edit the placeholders:

- `infra/k8s/02-secrets.yaml` — set a real `JWT_SECRET`, `POSTGRES_PASSWORD`, and
  the per-service `*_DATABASE_URL`s. **In production, do not commit these** — use
  AWS Secrets Manager + External Secrets Operator and drop this file from the
  kustomization. If using RDS, point the URLs at the RDS endpoint.
- Replace the `<ECR_REGISTRY>` placeholder in the manifests. Easiest is the
  `images:` block in `infra/k8s/kustomization.yaml`:

```bash
cd infra/k8s
kustomize edit set image \
  "<ECR_REGISTRY>/super-gopher-bros/api-gateway=$ECR_REGISTRY/super-gopher-bros/api-gateway:latest"
# ...repeat per service, or hand-edit the manifests.
```

## 5. Deploy the application

```bash
kubectl apply -k infra/k8s
```

This applies the namespace, ConfigMap/Secret, Postgres StatefulSet, the Strimzi
`Kafka` + `KafkaTopic` CRs, all 8 app Deployments + Services, the Ingress, and the
HPAs.

## 6. Verify

```bash
kubectl -n super-gopher-bros get pods
kubectl -n super-gopher-bros get svc
kubectl -n super-gopher-bros get kafka,kafkatopic       # Strimzi resources Ready
kubectl -n super-gopher-bros get hpa
kubectl -n super-gopher-bros get ingress sgb-ingress    # ADDRESS = ALB hostname

# Health-check a service directly:
kubectl -n super-gopher-bros port-forward svc/api-gateway 8080:8080 &
curl -s localhost:8080/health
```

Wait for the Ingress `ADDRESS` to be populated (the ALB takes a minute or two).

## 7. Reach the game

Point your DNS (Route 53 / CNAME) for the host in `30-ingress.yaml`
(`supergopherbros.example.com`) at the ALB hostname, then open it in a browser.
For a quick test without DNS, hit the ALB address directly (the host rule must
match — either set a real host and a matching `Host` header, or remove the `host:`
field to match any).

```bash
ALB=$(kubectl -n super-gopher-bros get ingress sgb-ingress \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')
echo "Game: http://$ALB/   API: http://$ALB/api/..."
```

For TLS, attach an ACM certificate via the
`alb.ingress.kubernetes.io/certificate-arn` annotation and enable the HTTP→HTTPS
redirect (commented in `30-ingress.yaml`).

## Teardown

```bash
kubectl delete -k infra/k8s
helm uninstall aws-load-balancer-controller -n kube-system
helm uninstall strimzi-operator -n super-gopher-bros
cd infra/terraform && terraform destroy
```
