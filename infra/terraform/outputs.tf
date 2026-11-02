output "iot_core_mqtt_topic_rule_arn" {
  description = "ARN of the AWS IoT Core Topic Rule routing 60GHz mmWave radar events"
  value       = aws_iot_topic_rule.radar_events_rule.arn
}

output "cognito_user_pool_id" {
  description = "Amazon Cognito User Pool ID for EPO authentication"
  value       = aws_cognito_user_pool.epo_users.id
}

output "cognito_app_client_id" {
  description = "Amazon Cognito App Client ID"
  value       = aws_cognito_user_pool_client.epo_client.id
}

output "dynamodb_iot_table_name" {
  description = "Amazon DynamoDB table name for high-velocity 60GHz radar telemetry"
  value       = aws_dynamodb_table.iot_telemetry.name
}

output "api_gateway_http_endpoint" {
  description = "Amazon API Gateway HTTP API endpoint for FastAPI backend"
  value       = aws_apigatewayv2_api.http_api.api_endpoint
}

output "api_gateway_websocket_endpoint" {
  description = "Amazon API Gateway WebSocket endpoint for live monitoring"
  value       = aws_apigatewayv2_api.ws_api.api_endpoint
}

output "cloudfront_distribution_domain" {
  description = "Amazon CloudFront global CDN domain for EPO Web Application"
  value       = aws_cloudfront_distribution.web_cdn.domain_name
}

output "kms_master_key_arn" {
  description = "Customer-managed AWS KMS Key ARN used for encryption at rest"
  value       = aws_kms_key.epo_cmk.arn
}
