# EPO Staging Environment (Pre-Production EU & India Verification)
environment                 = "staging"
aws_region                  = "eu-central-1"
enable_expensive_resources  = true
enable_rds_multi_az         = false
rds_instance_class          = "db.t4g.micro"
rds_allocated_storage_gb    = 30
backup_retention_days       = 14
lambda_memory_mb            = 1024
alert_notification_email    = "staging-alerts@epo-health.in"
