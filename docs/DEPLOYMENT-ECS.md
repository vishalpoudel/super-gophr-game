# Deploying to Amazon ECS Fargate (alternative)

An alternative production path that avoids running Kubernetes: **Amazon ECS on
Fargate** for the containers, **Amazon MSK** for Kafka, and **Amazon RDS for
PostgreSQL** for the databases. The *same container images* built for EKS run
unchanged here — only the orchestration layer differs. All ports, env vars and
topics follow [`CONTRACT.md`](CONTRACT.md).

This guide is conceptual but concrete; it maps each Kubernetes object to its ECS
equivalent so you can wire it up with the AWS CLI, the console, or Terraform.

## Why ECS Fargate?

- **No cluster to manage** — Fargate runs containers serverless; no nodes to
  patch or scale.
- **Tight AWS integration** — MSK (Kafka), RDS (Postgres), Cloud Map (service
  discovery), ALB, IAM, and CloudWatch all plug in directly.
- Good fit when the team prefers managed AWS primitives over Kubernetes.

## Component mapping (EKS → ECS)

| EKS | ECS Fargate equivalent |
|---|---|
| Deployment | ECS **Service** + **Task Definition** |
| Pod | ECS **Task** (one container per task here) |
| ClusterIP Service | **Cloud Map** service (private DNS, `*.sgb.local`) |
| Ingress (ALB) | **ALB** with listener rules → target groups |
| ConfigMap / Secret | Task def `environment` + `secrets` (from **Secrets Manager** / **SSM**) |
| HPA | ECS **Service Auto Scaling** (target-tracking on CPU) |
| StatefulSet Postgres | **Amazon RDS for PostgreSQL** |
| Strimzi Kafka | **Amazon MSK** |
| EKS namespace | ECS **cluster** + tag/naming convention |

## 1. Networking and managed data services

1. **VPC** with public + private subnets across 2–3 AZs (reuse the Terraform VPC
   module, or the one provisioned for EKS).
2. **Amazon RDS for PostgreSQL 17** in private subnets. After it is up, create the
   four databases (`authdb`, `profiledb`, `leaderboarddb`, `notificationdb`) with
   `psql` or a one-off migration task — RDS only creates the initial `db_name`.
   Store the connection strings in **Secrets Manager** as
   `super-gopher-bros/<service>/DATABASE_URL`.
3. **Amazon MSK** in the same private subnets. Capture the bootstrap broker string
   — this becomes `KAFKA_BROKERS` for every service that talks to Kafka. Create the
   topics up front (auto-create is off on MSK by default):

   ```bash
   kafka-topics.sh --bootstrap-server "$MSK_BROKERS" --create \
     --topic game.events --partitions 3 --replication-factor 2
   kafka-topics.sh --bootstrap-server "$MSK_BROKERS" --create \
     --topic score.events --partitions 3 --replication-factor 2
   kafka-topics.sh --bootstrap-server "$MSK_BROKERS" --create \
     --topic achievement.events --partitions 3 --replication-factor 2
   ```

   (Both RDS and MSK can be provisioned with the optional Terraform toggles —
   `enable_rds=true`, `enable_msk=true` — in `infra/terraform/`.)

## 2. Push images to ECR

Identical to the EKS flow — see [`DEPLOYMENT-EKS.md`](DEPLOYMENT-EKS.md) step 2.
The same `super-gopher-bros/<service>:latest` images are reused.

## 3. Service discovery (Cloud Map)

Create a **private DNS namespace** (e.g. `sgb.local`) in AWS Cloud Map. Register
each ECS service so the gateway can reach `auth-service.sgb.local:8081`,
`game-session-service.sgb.local:8082`, etc. Set the gateway's `*_SERVICE_URL`
env vars to these names:

```
AUTH_SERVICE_URL         = http://auth-service.sgb.local:8081
GAME_SESSION_SERVICE_URL = http://game-session-service.sgb.local:8082
PROFILE_SERVICE_URL      = http://profile-service.sgb.local:8000
LEADERBOARD_SERVICE_URL  = http://leaderboard-service.sgb.local:8001
NOTIFICATION_SERVICE_URL = http://notification-service.sgb.local:8084
```

## 4. Task definitions (one per service)

Each service is a Fargate task definition. Pattern (shown for auth-service):

```json
{
  "family": "auth-service",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "arn:aws:iam::<acct>:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    {
      "name": "auth-service",
      "image": "<ECR_REGISTRY>/super-gopher-bros/auth-service:latest",
      "portMappings": [{ "containerPort": 8081, "protocol": "tcp" }],
      "environment": [
        { "name": "PORT", "value": "8081" },
        { "name": "JWT_ISSUER", "value": "super-gopher-bros" }
      ],
      "secrets": [
        { "name": "JWT_SECRET",   "valueFrom": "arn:aws:secretsmanager:<region>:<acct>:secret:super-gopher-bros/JWT_SECRET" },
        { "name": "DATABASE_URL", "valueFrom": "arn:aws:secretsmanager:<region>:<acct>:secret:super-gopher-bros/auth-service/DATABASE_URL" }
      ],
      "healthCheck": {
        "command": ["CMD-SHELL", "wget -qO- http://localhost:8081/health || exit 1"],
        "interval": 30, "timeout": 5, "retries": 3
      },
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/super-gopher-bros/auth-service",
          "awslogs-region": "<region>",
          "awslogs-stream-prefix": "auth"
        }
      }
    }
  ]
}
```

Per-service specifics (mirror the contract):

| Task | Port | Env (besides PORT) | Secrets |
|---|---|---|---|
| api-gateway | 8080 | `JWT_ISSUER`, all `*_SERVICE_URL` | `JWT_SECRET` |
| auth-service | 8081 | `JWT_ISSUER` | `JWT_SECRET`, `DATABASE_URL` (authdb) |
| game-session-service | 8082 | `KAFKA_BROKERS` (MSK) | — |
| scoring-service | 8083 | `KAFKA_BROKERS` (MSK) | — |
| notification-service | 8084 | `KAFKA_BROKERS` (MSK) | `DATABASE_URL` (notificationdb) |
| profile-service | 8000 | `KAFKA_BROKERS` (MSK) | `DATABASE_URL` (profiledb) |
| leaderboard-service | 8001 | `KAFKA_BROKERS` (MSK) | `DATABASE_URL` (leaderboarddb) |
| frontend | 80 | — | — |

## 5. ECS services

For each task definition create an ECS **Service** (launch type FARGATE) in the
private subnets with a dedicated security group:

- `desiredCount: 2` for HA.
- Attach the Cloud Map service registry for discovery.
- For `api-gateway` and `frontend`, also attach to an ALB **target group**.
- Allow security-group ingress: gateway ← ALB; downstream services ← gateway;
  RDS ← services on 5432; MSK ← services on 9092/9098.

## 6. ALB and routing

Create an internet-facing **ALB** with two target groups and host/path rules
mirroring the EKS Ingress:

- `/api/*` → **api-gateway** target group (port 8080).
- `/*` (default) → **frontend** target group (port 80).

Use ALB health checks against `/health` (gateway) and `/` (frontend). Add an
HTTPS listener with an ACM certificate and redirect HTTP→HTTPS for production.

## 7. Auto scaling

Register the ECS services as scalable targets and attach **target-tracking**
policies (e.g. keep average CPU at 60%), the ECS analog of the Kubernetes HPAs —
prioritize `api-gateway`, `scoring-service`, and `leaderboard-service`.

## 8. Verify and reach the game

```bash
aws ecs list-services --cluster super-gopher-bros
aws ecs describe-services --cluster super-gopher-bros --services api-gateway
# ALB DNS name from the console or:
aws elbv2 describe-load-balancers --names super-gopher-bros-alb \
  --query 'LoadBalancers[0].DNSName' --output text
```

Point DNS at the ALB and open it. `/api/*` reaches the gateway; everything else
serves the React frontend — identical behavior to the EKS deployment.
