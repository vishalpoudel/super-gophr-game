output "region" {
  description = "AWS region."
  value       = var.region
}

output "cluster_name" {
  description = "EKS cluster name."
  value       = module.eks.cluster_name
}

output "cluster_endpoint" {
  description = "EKS API server endpoint."
  value       = module.eks.cluster_endpoint
}

output "cluster_certificate_authority_data" {
  description = "Base64 cluster CA cert."
  value       = module.eks.cluster_certificate_authority_data
  sensitive   = true
}

output "configure_kubectl" {
  description = "Run this to point kubectl at the new cluster."
  value       = "aws eks update-kubeconfig --region ${var.region} --name ${module.eks.cluster_name}"
}

output "ecr_registry" {
  description = "ECR registry host. Substitute for <ECR_REGISTRY> in the k8s manifests."
  value       = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com"
}

output "ecr_repository_urls" {
  description = "Full push URLs for each service repository."
  value       = { for k, r in aws_ecr_repository.this : k => r.repository_url }
}

output "rds_endpoint" {
  description = "RDS endpoint (null when enable_rds = false)."
  value       = var.enable_rds ? aws_db_instance.this[0].endpoint : null
}

output "msk_bootstrap_brokers" {
  description = "MSK plaintext bootstrap brokers (null when enable_msk = false). Use as KAFKA_BROKERS."
  value       = var.enable_msk ? aws_msk_cluster.this[0].bootstrap_brokers : null
}
