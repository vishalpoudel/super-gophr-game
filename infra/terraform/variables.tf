variable "region" {
  description = "AWS region to deploy into."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Name prefix for all resources."
  type        = string
  default     = "super-gopher-bros"
}

variable "cluster_version" {
  description = "EKS Kubernetes control-plane version."
  type        = string
  default     = "1.31"
}

# ---------------------------------------------------------------------------
# Networking
# ---------------------------------------------------------------------------
variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.0.0.0/16"
}

variable "azs" {
  description = "Availability zones to spread subnets across."
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b", "us-east-1c"]
}

# ---------------------------------------------------------------------------
# Managed node group
# ---------------------------------------------------------------------------
variable "node_instance_types" {
  description = "Instance types for the EKS managed node group."
  type        = list(string)
  default     = ["t3.large"]
}

variable "node_desired_size" {
  description = "Desired number of worker nodes."
  type        = number
  default     = 3
}

variable "node_min_size" {
  description = "Minimum number of worker nodes."
  type        = number
  default     = 2
}

variable "node_max_size" {
  description = "Maximum number of worker nodes."
  type        = number
  default     = 5
}

# ---------------------------------------------------------------------------
# ECR — one repository per buildable image (8 total).
# ---------------------------------------------------------------------------
variable "ecr_repositories" {
  description = "Service names; one ECR repo created per entry as super-gopher-bros/<name>."
  type        = list(string)
  default = [
    "api-gateway",
    "auth-service",
    "game-session-service",
    "scoring-service",
    "notification-service",
    "profile-service",
    "leaderboard-service",
    "frontend",
  ]
}

# ---------------------------------------------------------------------------
# Optional managed data services (default OFF to keep cost down).
# ---------------------------------------------------------------------------
variable "enable_rds" {
  description = "Provision an Amazon RDS for PostgreSQL instance (prod-recommended over in-cluster Postgres)."
  type        = bool
  default     = false
}

variable "rds_instance_class" {
  description = "RDS instance class."
  type        = string
  default     = "db.t3.medium"
}

variable "rds_allocated_storage" {
  description = "RDS allocated storage (GiB)."
  type        = number
  default     = 20
}

variable "rds_username" {
  description = "Master username for RDS."
  type        = string
  default     = "postgres"
}

variable "rds_password" {
  description = "Master password for RDS. Leave empty to auto-generate. Prefer Secrets Manager in real use."
  type        = string
  default     = ""
  sensitive   = true
}

variable "enable_msk" {
  description = "Provision an Amazon MSK (managed Kafka) cluster (prod-recommended over in-cluster Strimzi)."
  type        = bool
  default     = false
}

variable "msk_kafka_version" {
  description = "Kafka version for MSK."
  type        = string
  default     = "3.7.x"
}

variable "msk_instance_type" {
  description = "Broker instance type for MSK."
  type        = string
  default     = "kafka.m5.large"
}

variable "msk_broker_count" {
  description = "Number of MSK broker nodes (must be a multiple of the number of subnets)."
  type        = number
  default     = 2
}
