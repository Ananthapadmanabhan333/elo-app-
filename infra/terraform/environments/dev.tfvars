# EPO Development Environment (Cost-Aware Zero-Fixed-Compute Configuration)
environment                 = "dev"
aws_region                  = "ap-south-1"
enable_expensive_resources  = false
enable_rds_multi_az         = false
rds_instance_class          = "db.t4g.micro"
rds_allocated_storage_gb    = 20
backup_retention_days       = 7
lambda_memory_mb            = 512
alert_notification_email    = "dev-alerts@epo-health.in"
