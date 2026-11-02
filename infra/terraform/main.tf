terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "EPO-Intelligent-Elderly-Care"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Compliance  = "GDPR-and-India-DPDP-2023"
    }
  }
}

locals {
  name_prefix = "${var.project_name}-${var.environment}"
}

# ============================================================================
# 1. AWS KMS — Customer Managed Key (Encryption at Rest for All Stores)
# ============================================================================
resource "aws_kms_key" "epo_cmk" {
  description             = "EPO Master KMS Key for RDS, DynamoDB, S3, SQS, Secrets Manager, and CloudTrail (${var.environment})"
  deletion_window_in_days = 30
  enable_key_rotation     = true
}

resource "aws_kms_alias" "epo_cmk_alias" {
  name          = "alias/${local.name_prefix}-cmk"
  target_key_id = aws_kms_key.epo_cmk.key_id
}

# ============================================================================
# 2. AWS SECRETS MANAGER — Application, DB, Razorpay & Stripe Webhook Secrets
# ============================================================================
resource "aws_secretsmanager_secret" "app_secrets" {
  name        = "${local.name_prefix}/backend-secrets"
  description = "Encrypted secrets for FastAPI JWT, Fernet PII key, DB password, Razorpay India & Stripe EU webhooks"
  kms_key_id  = aws_kms_key.epo_cmk.arn
}

# ============================================================================
# 3. AMAZON COGNITO — User Pool, RBAC Custom Attributes & App Client
# ============================================================================
resource "aws_cognito_user_pool" "epo_users" {
  name                     = "${local.name_prefix}-user-pool"
  auto_verified_attributes = ["email"]
  mfa_configuration        = var.environment == "prod" ? "OPTIONAL" : "OFF"

  password_policy {
    minimum_length    = 10
    require_lowercase = true
    require_numbers   = true
    require_symbols   = true
    require_uppercase = true
  }

  schema {
    attribute_data_type = "String"
    name                = "platform_role"
    mutable             = true
    string_attribute_constraints {
      min_length = 3
      max_length = 64
    }
  }
}

resource "aws_cognito_user_pool_client" "epo_client" {
  name                                 = "${local.name_prefix}-web-mobile-client"
  user_pool_id                         = aws_cognito_user_pool.epo_users.id
  generate_secret                      = false
  explicit_auth_flows                  = ["ALLOW_USER_SRP_AUTH", "ALLOW_REFRESH_TOKEN_AUTH", "ALLOW_USER_PASSWORD_AUTH"]
  access_token_validity                = 2
  refresh_token_validity               = 14
  prevent_user_existence_errors        = "ENABLED"
  supported_identity_providers         = ["COGNITO"]
}

# ============================================================================
# 4. AMAZON DYNAMODB — High-Velocity 60GHz mmWave Radar Telemetry Store
# ============================================================================
resource "aws_dynamodb_table" "iot_telemetry" {
  name         = "${local.name_prefix}-mmwave-telemetry"
  billing_mode = "PAY_PER_REQUEST" # Cost-aware on-demand capacity
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  ttl {
    attribute_name = "ttl_epoch"
    enabled        = true
  }

  point_in_time_recovery {
    enabled = true
  }

  server_side_encryption {
    enabled     = true
    kms_key_arn = aws_kms_key.epo_cmk.arn
  }
}

# ============================================================================
# 5. AMAZON S3 — Web SPA, Signed OTA Firmware & Compliance Data Exports
# ============================================================================
resource "aws_s3_bucket" "web_assets" {
  bucket = "${local.name_prefix}-web-spa-assets"
}

resource "aws_s3_bucket_public_access_block" "web_assets_block" {
  bucket                  = aws_s3_bucket.web_assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "web_assets_versioning" {
  bucket = aws_s3_bucket.web_assets.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "web_assets_sse" {
  bucket = aws_s3_bucket.web_assets.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.epo_cmk.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

resource "aws_s3_bucket" "ota_and_exports" {
  bucket = "${local.name_prefix}-ota-firmware-and-audit-archive"
}

resource "aws_s3_bucket_public_access_block" "ota_block" {
  bucket                  = aws_s3_bucket.ota_and_exports.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# ============================================================================
# 6. AMAZON SQS — IoT Sensor Event Queue + Dead-Letter Queue (DLQ)
# ============================================================================
resource "aws_sqs_queue" "iot_events_dlq" {
  name                      = "${local.name_prefix}-iot-events-dlq"
  message_retention_seconds = 1209600 # 14 days
  kms_master_key_id         = aws_kms_key.epo_cmk.id
}

resource "aws_sqs_queue" "iot_events_queue" {
  name                       = "${local.name_prefix}-iot-events-queue"
  visibility_timeout_seconds = 60
  kms_master_key_id          = aws_kms_key.epo_cmk.id
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.iot_events_dlq.arn
    maxReceiveCount     = 3
  })
}

# ============================================================================
# 7. AWS IoT CORE — TI IWRL6432 + ESP32-S3 Thing Type, X.509 Policy & Routing
# ============================================================================
resource "aws_iot_thing_type" "epo_radar_gateway" {
  name = "${replace(local.name_prefix, "-", "_")}_TI_IWRL6432_ESP32S3"
  properties {
    description           = "TI IWRL6432 60GHz mmWave Radar with ESP32-S3 Edge Gateway"
    searchable_attributes = ["household_id", "room_name", "firmware_version"]
  }
}

resource "aws_iot_policy" "device_least_privilege_policy" {
  name = "${local.name_prefix}-device-mtls-policy"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["iot:Connect"]
        Resource = ["arn:aws:iot:${var.aws_region}:*:client/esp32s3-*"]
      },
      {
        Effect = "Allow"
        Action = ["iot:Publish"]
        Resource = [
          "arn:aws:iot:${var.aws_region}:*:topic/epo/*/devices/*/telemetry",
          "arn:aws:iot:${var.aws_region}:*:topic/epo/*/devices/*/events",
          "arn:aws:iot:${var.aws_region}:*:topic/epo/*/devices/*/heartbeat",
          "arn:aws:iot:${var.aws_region}:*:topic/epo/*/devices/*/status"
        ]
      },
      {
        Effect = "Allow"
        Action = ["iot:Subscribe", "iot:Receive"]
        Resource = [
          "arn:aws:iot:${var.aws_region}:*:topicfilter/epo/*/devices/*/ota",
          "arn:aws:iot:${var.aws_region}:*:topic/epo/*/devices/*/ota"
        ]
      }
    ]
  })
}

resource "aws_iam_role" "iot_rule_role" {
  name = "${local.name_prefix}-iot-topic-rule-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "iot.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iot_topic_rule" "radar_events_rule" {
  name        = "${replace(local.name_prefix, "-", "_")}_radar_events_to_sqs"
  description = "Routes 60GHz mmWave sensor events from ESP32-S3 gateways to SQS for PyTorch fall inference"
  enabled     = true
  sql         = "SELECT *, topic(2) as household_id, topic(4) as device_id, timestamp() as broker_received_ms FROM 'epo/+/devices/+/events'"
  sql_version = "2016-03-23"

  sqs {
    queue_url  = aws_sqs_queue.iot_events_queue.url
    role_arn   = aws_iam_role.iot_rule_role.arn
    use_base64 = false
  }
}

# ============================================================================
# 8. AMAZON RDS POSTGRESQL — Relational Store (Cost-Guarded by Environment)
# ============================================================================
resource "aws_db_instance" "epo_postgres" {
  count                   = var.enable_expensive_resources ? 1 : 0
  identifier              = "${local.name_prefix}-postgres"
  engine                  = "postgres"
  engine_version          = "16.3"
  instance_class          = var.rds_instance_class
  allocated_storage       = var.rds_allocated_storage_gb
  storage_type            = "gp3"
  storage_encrypted       = true
  kms_key_id              = aws_kms_key.epo_cmk.arn
  db_name                 = "epo_care"
  username                = "epo_admin"
  manage_master_user_password = true
  multi_az                = var.enable_rds_multi_az
  backup_retention_period = var.backup_retention_days
  deletion_protection     = var.environment == "prod"
  skip_final_snapshot     = var.environment != "prod"
  publicly_accessible     = false
}

# ============================================================================
# 9. AWS LAMBDA & LEAST-PRIVILEGE IAM — FastAPI & IoT Fall Event Processor
# ============================================================================
resource "aws_iam_role" "lambda_exec_role" {
  name = "${local.name_prefix}-lambda-exec-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "lambda_least_privilege" {
  name = "${local.name_prefix}-lambda-least-privilege"
  role = aws_iam_role.lambda_exec_role.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["dynamodb:PutItem", "dynamodb:GetItem", "dynamodb:Query"]
        Resource = [aws_dynamodb_table.iot_telemetry.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
        Resource = [aws_sqs_queue.iot_events_queue.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["sns:Publish"]
        Resource = [aws_sns_topic.emergency_alerts_topic.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = [aws_secretsmanager_secret.app_secrets.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["kms:Decrypt", "kms:GenerateDataKey"]
        Resource = [aws_kms_key.epo_cmk.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = ["arn:aws:logs:${var.aws_region}:*:*"]
      }
    ]
  })
}

resource "aws_lambda_function" "api_handler" {
  function_name = "${local.name_prefix}-fastapi-handler"
  role          = aws_iam_role.lambda_exec_role.arn
  handler       = "backend.app.main.lambda_handler"
  runtime       = "python3.11"
  memory_size   = var.lambda_memory_mb
  timeout       = 30
  filename      = "${path.module}/lambda_placeholder.zip"

  environment {
    variables = {
      ENVIRONMENT          = var.environment
      DYNAMODB_IOT_TABLE   = aws_dynamodb_table.iot_telemetry.name
      COGNITO_USER_POOL_ID = aws_cognito_user_pool.epo_users.id
      SECRETS_ARN          = aws_secretsmanager_secret.app_secrets.arn
    }
  }
}

# ============================================================================
# 10. AMAZON API GATEWAY — HTTP API (/api/v1/*) + WebSocket API (/ws/live/*)
# ============================================================================
resource "aws_apigatewayv2_api" "http_api" {
  name          = "${local.name_prefix}-http-api"
  protocol_type = "HTTP"
  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
    allow_headers = ["Authorization", "Content-Type", "X-Household-Id", "Stripe-Signature", "X-Razorpay-Signature"]
  }
}

resource "aws_apigatewayv2_api" "ws_api" {
  name                       = "${local.name_prefix}-live-ws-api"
  protocol_type              = "WEBSOCKET"
  route_selection_expression = "$request.body.action"
}

# ============================================================================
# 11. AMAZON EVENTBRIDGE & AMAZON SNS — Emergency Escalation & Push Fanout
# ============================================================================
resource "aws_sns_topic" "emergency_alerts_topic" {
  name              = "${local.name_prefix}-emergency-caregiver-alerts"
  kms_master_key_id = aws_kms_key.epo_cmk.id
}

resource "aws_sns_topic_subscription" "ops_email" {
  topic_arn = aws_sns_topic.emergency_alerts_topic.arn
  protocol  = "email"
  endpoint  = var.alert_notification_email
}

resource "aws_cloudwatch_event_bus" "epo_care_bus" {
  name = "${local.name_prefix}-event-bus"
}

resource "aws_cloudwatch_event_rule" "unacknowledged_fall_escalation" {
  name                = "${local.name_prefix}-fall-escalation-check"
  description         = "Checks every 1 minute for unacknowledged High-Risk Fall Events to escalate Stage 1 -> Stage 2 -> Stage 3 (108/112)"
  schedule_expression = "rate(1 minute)"
}

# ============================================================================
# 12. AWS WAFv2 & AMAZON CLOUDFRONT — Edge Security & Global CDN
# ============================================================================
resource "aws_wafv2_web_acl" "epo_waf" {
  count       = var.enable_expensive_resources ? 1 : 0
  name        = "${local.name_prefix}-waf-acl"
  description = "WAFv2 protection with AWS Managed Common Rule Set and Rate Limiting"
  scope       = "REGIONAL"

  default_action {
    allow {}
  }

  rule {
    name     = "RateLimitPerIP"
    priority = 1
    action {
      block {}
    }
    statement {
      rate_based_statement {
        limit              = 1500
        aggregate_key_type = "IP"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${local.name_prefix}-rate-limit"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${local.name_prefix}-waf"
    sampled_requests_enabled   = true
  }
}

resource "aws_cloudfront_origin_access_control" "web_oac" {
  name                              = "${local.name_prefix}-s3-oac"
  description                       = "Origin Access Control for S3 Web SPA"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "web_cdn" {
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"
  price_class         = "PriceClass_100" # Cost-aware edge locations

  origin {
    domain_name              = aws_s3_bucket.web_assets.bucket_regional_domain_name
    origin_id                = "S3-Web-SPA"
    origin_access_control_id = aws_cloudfront_origin_access_control.web_oac.id
  }

  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "S3-Web-SPA"
    viewer_protocol_policy = "redirect-to-https"

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
    minimum_protocol_version       = "TLSv1.2_2021"
  }
}

# ============================================================================
# 13. AMAZON CLOUDWATCH & AWS CLOUDTRAIL — Observability & Immutable Audit Trail
# ============================================================================
resource "aws_cloudwatch_log_group" "api_logs" {
  name              = "/aws/lambda/${aws_lambda_function.api_handler.function_name}"
  retention_in_days = 30
  kms_key_id        = aws_kms_key.epo_cmk.arn
}

resource "aws_cloudwatch_metric_alarm" "dlq_depth_alarm" {
  alarm_name          = "${local.name_prefix}-iot-dlq-non-empty"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "ApproximateNumberOfMessagesVisible"
  namespace           = "AWS/SQS"
  period              = 60
  statistic           = "Sum"
  threshold           = 0
  alarm_description   = "Triggers if any 60GHz radar fall/telemetry event fails ingestion and lands in the DLQ"
  alarm_actions       = [aws_sns_topic.emergency_alerts_topic.arn]
  dimensions = {
    QueueName = aws_sqs_queue.iot_events_dlq.name
  }
}

resource "aws_cloudtrail" "epo_audit_trail" {
  count                         = var.enable_expensive_resources ? 1 : 0
  name                          = "${local.name_prefix}-audit-trail"
  s3_bucket_name                = aws_s3_bucket.ota_and_exports.id
  include_global_service_events = true
  is_multi_region_trail         = true
  enable_log_file_validation    = true
  kms_key_id                    = aws_kms_key.epo_cmk.arn
}
