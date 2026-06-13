# ---------------------------------------------------------------------------
# Super Gopher Bros — EKS platform (starting point; comments mark where to
# harden for production). Uses the community VPC + EKS modules.
# ---------------------------------------------------------------------------

data "aws_caller_identity" "current" {}

locals {
  name = var.project_name
  tags = {
    Project = var.project_name
  }
}

# ---------------------------------------------------------------------------
# VPC
# ---------------------------------------------------------------------------
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.13"

  name = "${local.name}-vpc"
  cidr = var.vpc_cidr
  azs  = var.azs

  private_subnets = [for i, _ in var.azs : cidrsubnet(var.vpc_cidr, 4, i)]
  public_subnets  = [for i, _ in var.azs : cidrsubnet(var.vpc_cidr, 4, i + 8)]

  enable_nat_gateway   = true
  single_nat_gateway   = true # cost-saving; use one-per-AZ for prod HA
  enable_dns_hostnames = true

  # Tags required for the AWS Load Balancer Controller to discover subnets.
  public_subnet_tags = {
    "kubernetes.io/role/elb" = "1"
  }
  private_subnet_tags = {
    "kubernetes.io/role/internal-elb" = "1"
  }

  tags = local.tags
}

# ---------------------------------------------------------------------------
# EKS cluster + managed node group
# ---------------------------------------------------------------------------
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.24"

  cluster_name    = local.name
  cluster_version = var.cluster_version

  cluster_endpoint_public_access = true # lock down to your IP / private in prod

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  # Core addons. The EBS CSI driver backs the gp3 StorageClass used by the
  # Postgres StatefulSet and Strimzi.
  cluster_addons = {
    coredns            = {}
    kube-proxy         = {}
    vpc-cni            = {}
    aws-ebs-csi-driver = {}
    metrics-server     = {} # enables HorizontalPodAutoscaler
  }

  eks_managed_node_groups = {
    default = {
      instance_types = var.node_instance_types
      desired_size   = var.node_desired_size
      min_size       = var.node_min_size
      max_size       = var.node_max_size
    }
  }

  # Grant the Terraform caller cluster-admin so you can kubectl immediately.
  enable_cluster_creator_admin_permissions = true

  tags = local.tags
}

# ---------------------------------------------------------------------------
# ECR repositories (one per image)
# ---------------------------------------------------------------------------
resource "aws_ecr_repository" "this" {
  for_each = toset(var.ecr_repositories)

  name                 = "${var.project_name}/${each.value}"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = local.tags
}

# Keep only the last 20 images per repo.
resource "aws_ecr_lifecycle_policy" "this" {
  for_each   = aws_ecr_repository.this
  repository = each.value.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep last 20 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 20
      }
      action = { type = "expire" }
    }]
  })
}

# ---------------------------------------------------------------------------
# OPTIONAL: Amazon RDS for PostgreSQL (prod-recommended data store)
# ---------------------------------------------------------------------------
resource "random_password" "rds" {
  count   = var.enable_rds && var.rds_password == "" ? 1 : 0
  length  = 20
  special = false
}

locals {
  rds_password = var.enable_rds ? (var.rds_password != "" ? var.rds_password : random_password.rds[0].result) : ""
}

resource "aws_db_subnet_group" "this" {
  count      = var.enable_rds ? 1 : 0
  name       = "${local.name}-db"
  subnet_ids = module.vpc.private_subnets
  tags       = local.tags
}

resource "aws_security_group" "rds" {
  count       = var.enable_rds ? 1 : 0
  name        = "${local.name}-rds"
  description = "Allow Postgres from within the VPC"
  vpc_id      = module.vpc.vpc_id

  ingress {
    description = "Postgres from VPC"
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = local.tags
}

resource "aws_db_instance" "this" {
  count                  = var.enable_rds ? 1 : 0
  identifier             = "${local.name}-pg"
  engine                 = "postgres"
  engine_version         = "17"
  instance_class         = var.rds_instance_class
  allocated_storage      = var.rds_allocated_storage
  storage_type           = "gp3"
  db_name                = "postgres"
  username               = var.rds_username
  password               = local.rds_password
  db_subnet_group_name   = aws_db_subnet_group.this[0].name
  vpc_security_group_ids = [aws_security_group.rds[0].id]
  multi_az               = false # enable for prod HA
  skip_final_snapshot    = true  # set false for prod
  storage_encrypted      = true
  tags                   = local.tags

  # NOTE: the per-service databases (authdb, profiledb, ...) must be created
  # after provisioning (psql or a migration job). RDS only creates db_name.
}

# ---------------------------------------------------------------------------
# OPTIONAL: Amazon MSK (managed Kafka, prod-recommended)
# ---------------------------------------------------------------------------
resource "aws_security_group" "msk" {
  count       = var.enable_msk ? 1 : 0
  name        = "${local.name}-msk"
  description = "Allow Kafka from within the VPC"
  vpc_id      = module.vpc.vpc_id

  ingress {
    description = "Kafka plaintext/TLS from VPC"
    from_port   = 9092
    to_port     = 9098
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = local.tags
}

resource "aws_msk_cluster" "this" {
  count                  = var.enable_msk ? 1 : 0
  cluster_name           = local.name
  kafka_version          = var.msk_kafka_version
  number_of_broker_nodes = var.msk_broker_count

  broker_node_group_info {
    instance_type   = var.msk_instance_type
    client_subnets  = slice(module.vpc.private_subnets, 0, var.msk_broker_count)
    security_groups = [aws_security_group.msk[0].id]
    storage_info {
      ebs_storage_info {
        volume_size = 50
      }
    }
  }

  tags = local.tags
}
