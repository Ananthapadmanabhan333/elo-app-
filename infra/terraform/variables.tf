variable "environment" {
  description = "Deployment environment (dev, staging, prod)"
  type        = string
  default     = "dev"
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of: dev, staging, prod."
  }
}

variable "aws_region" {
  description = "Primary AWS region (ap-south-1 for India / eu-central-1 for EU)"
  type        = string
  default     = "eu-central-1"
}

variable "project_name" {
  description = "Project identifier prefix"
  type        = string
  default     = "epo-elderly-care"
}

variable "enable_expensive_resources" {
  description = "Cost-guard toggle: must be explicitly set to true to provision RDS PostgreSQL, Multi-AZ, or WAF rules in non-prod."
  type        = bool
  default     = false
}

variable "enable_rds_multi_az" {
  description = "Enable Multi-AZ standby replica for Amazon RDS PostgreSQL (recommended only for prod)."
  type        = bool
  default     = false
}

variable "rds_instance_class" {
  description = "Cost-aware RDS PostgreSQL instance class (db.t4g.micro free-tier/low-cost default)."
  type        = string
  default     = "db.t4g.micro"
}

variable "rds_allocated_storage_gb" {
  description = "Allocated storage in GB for RDS PostgreSQL."
  type        = number
  default     = 20
}

variable "backup_retention_days" {
  description = "Automated RDS backup retention window in days."
  type        = number
  default     = 7
}

variable "lambda_memory_mb" {
  description = "Memory allocation for FastAPI & IoT processor Lambda functions."
  type        = number
  default     = 512
}

variable "alert_notification_email" {
  description = "Operations email for CloudWatch and SNS emergency alerts."
  type        = string
  default     = "ops-alerts@epo-health.in"
}
