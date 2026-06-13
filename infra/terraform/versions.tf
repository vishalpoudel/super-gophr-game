terraform {
  required_version = ">= 1.9"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # Recommended for teams: use a remote backend with state locking. Configure
  # and uncomment for real use.
  # backend "s3" {
  #   bucket         = "my-tfstate-bucket"
  #   key            = "super-gopher-bros/eks/terraform.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "terraform-locks"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project   = "super-gopher-bros"
      ManagedBy = "terraform"
    }
  }
}
