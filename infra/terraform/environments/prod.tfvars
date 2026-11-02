# EPO Production Environment (High-Availability Multi-AZ Healthcare SaaS)
environment                 = "prod"
aws_region                  = "eu-central-1"
enable_expensive_resources  = true
enable_rds_multi_az         = true
rds_instance_class          = "db.t4g.medium"
rds_allocated_storage_gb    = 100
backup_retention_days       = 35
lambda_memory_mb            = 2048
alert_notification_email    = "noc-critical@epo-health.in"
