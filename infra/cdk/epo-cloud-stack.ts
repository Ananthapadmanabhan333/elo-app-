/**
 * EPO Intelligent Elderly Care — AWS CDK Infrastructure Definition
 * Complements `infra/terraform/` with a strongly typed AWS CDK v2 construct tree
 * covering AWS IoT Core, Lambda, API Gateway, RDS PostgreSQL, DynamoDB, S3, SQS,
 * EventBridge, SNS, Cognito, KMS, Secrets Manager, CloudWatch, CloudTrail, WAFv2 & CloudFront.
 */

export interface EpoStackProps {
  environment: 'dev' | 'staging' | 'prod';
  awsRegion: 'ap-south-1' | 'eu-central-1';
  enableExpensiveResources: boolean;
  enableRdsMultiAz: boolean;
}

export const EPO_CDK_ENVIRONMENT_CONFIGS: Record<'dev' | 'staging' | 'prod', EpoStackProps> = {
  dev: {
    environment: 'dev',
    awsRegion: 'ap-south-1',
    enableExpensiveResources: false, // Cost-aware default: no idle RDS/WAF hourly charges in dev
    enableRdsMultiAz: false,
  },
  staging: {
    environment: 'staging',
    awsRegion: 'eu-central-1',
    enableExpensiveResources: true,
    enableRdsMultiAz: false,
  },
  prod: {
    environment: 'prod',
    awsRegion: 'eu-central-1',
    enableExpensiveResources: true,
    enableRdsMultiAz: true,
  },
};

export function synthesizeCloudArchitectureManifest(env: 'dev' | 'staging' | 'prod' = 'dev') {
  const cfg = EPO_CDK_ENVIRONMENT_CONFIGS[env];
  return {
    stackName: `EpoIntelligentElderlyCareStack-${cfg.environment}`,
    region: cfg.awsRegion,
    costGuardActive: !cfg.enableExpensiveResources,
    services: {
      iotCore: {
        thingType: `EPO_TI_IWRL6432_ESP32S3_${cfg.environment}`,
        topicRuleSql:
          "SELECT *, topic(2) as household_id, topic(4) as device_id FROM 'epo/+/devices/+/events'",
        certificateAuth: 'X.509 mTLS TLS 1.3 (ALPN x-amzn-mqtt-ca)',
      },
      dynamodb: {
        tableName: `epo-elderly-care-${cfg.environment}-mmwave-telemetry`,
        partitionKey: 'pk',
        sortKey: 'sk',
        billingMode: 'PAY_PER_REQUEST',
        pitrEnabled: true,
      },
      rdsPostgres: {
        provisioned: cfg.enableExpensiveResources,
        engine: 'postgres-16.3',
        instanceClass: cfg.environment === 'prod' ? 'db.t4g.medium' : 'db.t4g.micro',
        multiAz: cfg.enableRdsMultiAz,
        storageEncryptedKms: true,
      },
      cognito: {
        userPoolName: `epo-elderly-care-${cfg.environment}-user-pool`,
        mfa: cfg.environment === 'prod' ? 'OPTIONAL' : 'OFF',
      },
      apiGateway: {
        httpApi: `epo-elderly-care-${cfg.environment}-http-api`,
        webSocketApi: `epo-elderly-care-${cfg.environment}-live-ws-api`,
      },
      messagingAndEvents: {
        sqsQueue: `epo-elderly-care-${cfg.environment}-iot-events-queue`,
        sqsDlq: `epo-elderly-care-${cfg.environment}-iot-events-dlq`,
        eventBridgeBus: `epo-elderly-care-${cfg.environment}-event-bus`,
        snsTopic: `epo-elderly-care-${cfg.environment}-emergency-caregiver-alerts`,
      },
      edgeAndSecurity: {
        kmsKeyAlias: `alias/epo-elderly-care-${cfg.environment}-cmk`,
        secretsManagerPath: `epo-elderly-care-${cfg.environment}/backend-secrets`,
        wafEnabled: cfg.enableExpensiveResources,
        cloudFrontPriceClass: 'PriceClass_100',
        cloudTrailMultiRegion: cfg.enableExpensiveResources,
      },
    },
  };
}
