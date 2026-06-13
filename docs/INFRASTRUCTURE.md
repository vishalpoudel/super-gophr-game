# Infrastructure

This document explains every infrastructure component, where it is defined, and
how the pieces fit together. Configuration values mirror
[`CONTRACT.md`](CONTRACT.md).

## Component map

| Concern | Local (dev) | EKS (prod) | Defined in |
|---|---|---|---|
| Orchestration | Docker Compose | Kubernetes (EKS) | `infra/docker-compose.yml`, `infra/k8s/` |
| Cluster platform | — | VPC + EKS + node group | `infra/terraform/` |
| Container registry | local build | Amazon ECR | `infra/terraform/main.tf` |
| Database | `postgres:17` container | StatefulSet (or **RDS**) | `infra/k8s/20-postgres.yaml`, `infra/terraform/main.tf` |
| Messaging | single-node KRaft Kafka | **Strimzi** operator (or **MSK**) | `infra/k8s/21-kafka-strimzi.yaml`, `infra/terraform/main.tf` |
| Ingress / LB | host port mapping | ALB via AWS LB Controller | `infra/k8s/30-ingress.yaml` |
| Autoscaling | — | HPA (Metrics Server) | `infra/k8s/31-hpa.yaml` |
| Config | compose `environment:` | ConfigMap | `infra/k8s/01-config.yaml` |
| Secrets | compose `environment:` | Secret (placeholder) | `infra/k8s/02-secrets.yaml` |

## Local: Docker Compose

`infra/docker-compose.yml` brings up the entire system on one machine on a single
bridge network (`sgb`). Build contexts point at each `services/<name>` and
`frontend/` Dockerfile. The frontend is published on host **3000**, the gateway on
**8080**. Service-to-service traffic uses Docker DNS (`auth-service`, `kafka`,
`postgres`, ...). Healthchecks gate `depends_on` so dependents start only once
Postgres/Kafka are ready.

- **Postgres** (`postgres:17`): user/pass `postgres`/`postgres`. `infra/postgres/init.sql`
  is mounted into `/docker-entrypoint-initdb.d/` and creates `authdb`, `profiledb`,
  `leaderboarddb`, `notificationdb` on first boot. Data persists in the `pgdata`
  volume.
- **Kafka** (`apache/kafka:latest`): single-node **KRaft** (no ZooKeeper). Chosen
  because the official Apache image is the smallest current option that runs
  combined broker+controller in one container, advertises a stable internal
  listener (`kafka:9092`), and supports `KAFKA_AUTO_CREATE_TOPICS_ENABLE=true`
  which the dev contract relies on. Data persists in the `kafkadata` volume.

## EKS: Kubernetes manifests (`infra/k8s/`)

Raw manifests tied together by `kustomization.yaml` (apply with
`kubectl apply -k infra/k8s`). Files are numbered by apply order.

- **Namespace** (`00`): everything lives in `super-gopher-bros`.
- **ConfigMap** (`01-config.yaml`): non-secret env shared across services —
  `KAFKA_BROKERS` (`sgb-kafka-bootstrap:9092`, the Strimzi bootstrap service),
  `JWT_ISSUER`, and the gateway's `*_SERVICE_URL` vars (ClusterIP DNS names).
- **Secret** (`02-secrets.yaml`): `JWT_SECRET`, `POSTGRES_PASSWORD`, and the
  per-service `*_DATABASE_URL`s. **Placeholder values only** — for production,
  do not commit secrets; use AWS Secrets Manager + the External Secrets Operator
  (or the Parameter Store CSI driver / Sealed Secrets) and drop this file from the
  kustomization.
- **App Deployments + Services** (`10`–`17`): one Deployment + ClusterIP Service
  per app service. Each has resource requests/limits, liveness + readiness probes
  on `/health` at the correct port, a non-root `securityContext`
  (`runAsNonRoot`, dropped capabilities, read-only root FS where possible), and env
  wired from the ConfigMap/Secret. Images are
  `<ECR_REGISTRY>/super-gopher-bros/<service>:latest` — replace `<ECR_REGISTRY>`
  (e.g. via the `images:` block in the kustomization).
- **Postgres** (`20-postgres.yaml`): a StatefulSet + headless Service + a
  `volumeClaimTemplate` on the `gp3` StorageClass (backed by the EBS CSI driver).
  An init ConfigMap creates the four databases on first boot. **RDS is recommended
  for real production** (managed backups, Multi-AZ, patching) — toggle it on in
  Terraform and point the `*_DATABASE_URL`s at the RDS endpoint, then drop this
  StatefulSet.
- **Kafka via Strimzi** (`21-kafka-strimzi.yaml`): a `KafkaNodePool` + `Kafka`
  custom resource in **KRaft** mode (single combined broker/controller), plus
  `KafkaTopic` CRs for `game.events`, `score.events`, `achievement.events`. The
  Strimzi cluster operator must be installed first (see
  [`DEPLOYMENT-EKS.md`](DEPLOYMENT-EKS.md)). The bootstrap service is named
  `sgb-kafka-bootstrap:9092` to match `KAFKA_BROKERS`. **Amazon MSK is the
  prod-recommended alternative** — provision via Terraform and set `KAFKA_BROKERS`
  to the MSK bootstrap brokers instead.
- **Ingress** (`30-ingress.yaml`): an ALB (AWS Load Balancer Controller) routing
  `/api` → `api-gateway:8080` and `/` → `frontend:80`. Requires the controller
  installed and subnets tagged for ELB discovery (Terraform does the tagging).
- **HPA** (`31-hpa.yaml`): HorizontalPodAutoscalers for `api-gateway`,
  `scoring-service`, and `leaderboard-service` (CPU-based). Requires the Metrics
  Server (enabled as an EKS addon in Terraform).

## EKS: Terraform (`infra/terraform/`)

Provisions the AWS platform using the community modules. `terraform >= 1.9`,
AWS provider `~> 5.70`.

- **VPC** (`terraform-aws-modules/vpc/aws`): public + private subnets across 3
  AZs, a NAT gateway, and the subnet tags the AWS LB Controller needs.
- **EKS** (`terraform-aws-modules/eks/aws`): the control plane (K8s 1.31 by
  default) plus one managed node group. Core addons are enabled: CoreDNS,
  kube-proxy, VPC CNI, the **EBS CSI driver** (backs the `gp3` StorageClass) and
  the **Metrics Server** (enables HPA). The Terraform caller is granted
  cluster-admin for immediate `kubectl` access.
- **ECR**: one repository per image (`super-gopher-bros/<service>`, 8 total) with
  scan-on-push and a lifecycle policy keeping the last 20 images.
- **RDS (optional, `enable_rds`, default off)**: a managed PostgreSQL 17 instance
  in private subnets with a VPC-scoped security group. The prod-recommended store.
- **MSK (optional, `enable_msk`, default off)**: a managed Kafka cluster. The
  prod-recommended messaging backbone. Both are off by default to keep cost down.

Outputs include `configure_kubectl`, the `ecr_registry` host, per-repo push URLs,
and (when enabled) the RDS endpoint and MSK bootstrap brokers.

## How it all fits together (prod)

1. **Terraform** builds the VPC, EKS cluster, node group, and ECR repos (plus
   optional RDS/MSK).
2. Images are built from each Dockerfile and **pushed to ECR**.
3. Cluster prerequisites are installed: **Strimzi**, the **AWS Load Balancer
   Controller** (EBS CSI + Metrics Server come from Terraform addons).
4. **`kubectl apply -k infra/k8s`** deploys config, secrets, Postgres/Kafka, the 8
   app workloads, the Ingress and HPAs.
5. The **ALB** fronts the frontend and gateway; players reach the game at the ALB
   hostname.

Step-by-step instructions: [`DEPLOYMENT-EKS.md`](DEPLOYMENT-EKS.md).
