# Super Gopher Bros — developer convenience targets.
# Local stack uses infra/docker-compose.yml; EKS targets are thin wrappers
# documented in docs/DEPLOYMENT-EKS.md.

COMPOSE := docker compose -f infra/docker-compose.yml

.DEFAULT_GOAL := help
.PHONY: help up down logs ps restart clean reset \
        tf-init tf-plan tf-apply eks-config eks-deploy eks-delete

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

## ----- Local dev (docker-compose) -----
up: ## Build and start the whole stack locally (frontend on :3000, gateway on :8080)
	$(COMPOSE) up --build -d

down: ## Stop the stack (keep volumes)
	$(COMPOSE) down

logs: ## Tail logs for all services (use `make logs S=auth-service` for one)
	$(COMPOSE) logs -f $(S)

ps: ## Show running containers
	$(COMPOSE) ps

restart: ## Recreate the stack
	$(COMPOSE) up --build -d --force-recreate

clean: ## Stop and remove containers, networks, and images built by compose
	$(COMPOSE) down --rmi local --remove-orphans

reset: ## Full reset: remove containers AND volumes (wipes Postgres + Kafka data)
	$(COMPOSE) down -v --remove-orphans

## ----- EKS provisioning (terraform) -----
tf-init: ## terraform init
	cd infra/terraform && terraform init

tf-plan: ## terraform plan
	cd infra/terraform && terraform plan

tf-apply: ## terraform apply (provisions VPC + EKS + ECR)
	cd infra/terraform && terraform apply

## ----- EKS deploy (kubectl) -----
eks-config: ## Point kubectl at the cluster (see `terraform output configure_kubectl`)
	@echo "Run: aws eks update-kubeconfig --region <region> --name super-gopher-bros"

eks-deploy: ## Apply all k8s manifests (after building/pushing images + installing operators)
	@echo "Prereqs: Strimzi operator, AWS LB Controller, EBS CSI, Metrics Server (see docs/DEPLOYMENT-EKS.md)"
	kubectl apply -k infra/k8s

eks-delete: ## Remove all app manifests from the cluster
	kubectl delete -k infra/k8s
