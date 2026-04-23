variable "aws_region" {
  description = "AWS region to deploy into"
  type        = string
  default     = "us-east-1"
}

variable "project" {
  description = "Project prefix used for all resource names"
  type        = string
  default     = "healthcare"
}

variable "environment" {
  description = "Environment tag (dev / staging / prod)"
  type        = string
  default     = "dev"
}

variable "bedrock_model_id" {
  description = "Amazon Bedrock model ARN suffix"
  type        = string
  default     = "anthropic.claude-3-sonnet-20240229-v1:0"
}
