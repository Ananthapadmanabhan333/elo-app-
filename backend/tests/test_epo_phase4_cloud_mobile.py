from __future__ import annotations

import json
import time
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.payment_gateways import payment_gateway_service

client = TestClient(app)
ROOT_DIR = Path(__file__).resolve().parents[2]


def _auth_headers(email: str = "anantha.p@epo-health.in", password: str = "EPO@Care2026!") -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_01_razorpay_india_sandbox_checkout_and_verified_webhook() -> None:
    """Verifies Razorpay India (INR) sandbox session creation, HMAC-SHA256 webhook verification, and idempotency."""
    headers = _auth_headers()

    # 1. Create Razorpay sandbox checkout session
    sess_resp = client.post(
        "/api/v1/payments/checkout/session",
        headers=headers,
        json={"household_id": "hh-trivandrum", "plan_id": "enterprise", "region": "IN"},
    )
    assert sess_resp.status_code == 200, sess_resp.text
    cs = sess_resp.json()["checkoutSession"]
    assert cs["provider"] == "razorpay"
    assert cs["mode"] == "sandbox"
    assert cs["currency"] == "INR"
    assert cs["amount_major"] == 1499
    assert cs["amount_minor"] == 149900

    # 2. Forged Razorpay webhook signature must be rejected (400)
    webhook_payload = {
        "event_id": "evt_rzp_test_99102",
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_sandbox_001",
                    "notes": {"household_id": "hh-trivandrum", "plan_id": "enterprise"},
                }
            }
        },
    }
    raw_bytes = json.dumps(webhook_payload).encode("utf-8")

    bad_wh = client.post(
        "/api/v1/payments/webhooks/razorpay",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Razorpay-Signature": "forged_signature_123"},
    )
    assert bad_wh.status_code == 400

    # 3. Valid HMAC-SHA256 Razorpay signature must succeed & update subscription + invoice
    valid_sig = payment_gateway_service.sign_razorpay_webhook_payload(raw_bytes)
    ok_wh = client.post(
        "/api/v1/payments/webhooks/razorpay",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Razorpay-Signature": valid_sig},
    )
    assert ok_wh.status_code == 200, ok_wh.text
    wh_data = ok_wh.json()
    assert wh_data["status"] == "verified_and_processed"
    assert wh_data["subscription"]["planId"] == "enterprise"
    assert wh_data["invoice"] is not None

    # 4. Replaying same webhook event_id must be idempotently ignored
    dup_wh = client.post(
        "/api/v1/payments/webhooks/razorpay",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "X-Razorpay-Signature": valid_sig},
    )
    assert dup_wh.status_code == 200
    assert dup_wh.json()["status"] == "duplicate_ignored"


def test_02_stripe_eu_sandbox_checkout_and_verified_webhook_lifecycle() -> None:
    """Verifies Stripe EU (EUR) sandbox session, Stripe-Signature t=...,v1=... verification, and lifecycle states."""
    headers = _auth_headers()

    # 1. Create Stripe EU sandbox checkout session
    sess_resp = client.post(
        "/api/v1/payments/checkout/session",
        headers=headers,
        json={"household_id": "hh-trivandrum", "plan_id": "pro", "region": "EU"},
    )
    assert sess_resp.status_code == 200
    cs = sess_resp.json()["checkoutSession"]
    assert cs["provider"] == "stripe"
    assert cs["mode"] == "sandbox"
    assert cs["currency"] == "EUR"
    assert cs["amount_major"] == 19
    assert cs["amount_minor"] == 1900

    # 2. Expired timestamp on Stripe-Signature (>300s old) must be rejected
    stripe_payload = {
        "id": "evt_stripe_sandbox_88101",
        "type": "checkout.session.completed",
        "data": {"object": {"metadata": {"household_id": "hh-trivandrum", "plan_id": "pro"}}},
    }
    raw_bytes = json.dumps(stripe_payload).encode("utf-8")
    stale_sig = payment_gateway_service.sign_stripe_webhook_payload(
        raw_bytes, timestamp=int(time.time()) - 900
    )
    stale_resp = client.post(
        "/api/v1/payments/webhooks/stripe",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "Stripe-Signature": stale_sig},
    )
    assert stale_resp.status_code == 400

    # 3. Valid current Stripe-Signature must succeed
    valid_sig = payment_gateway_service.sign_stripe_webhook_payload(raw_bytes)
    ok_resp = client.post(
        "/api/v1/payments/webhooks/stripe",
        content=raw_bytes,
        headers={"Content-Type": "application/json", "Stripe-Signature": valid_sig},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["status"] == "verified_and_processed"
    assert ok_resp.json()["subscription"]["planId"] == "pro"
    assert ok_resp.json()["subscription"]["status"] == "Active"


def test_03_mobile_push_registration_and_emergency_deep_links() -> None:
    """Tests mobile push notification registration and deep link resolution to Fall Alerts and Emergency Response."""
    headers = _auth_headers()

    push_resp = client.post(
        "/api/v1/mobile/push/register",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "expo_push_token": "ExponentPushToken[EPO-Mobile-Test-001]",
            "platform": "ios",
            "device_model": "iPhone 16 Pro",
        },
    )
    assert push_resp.status_code == 200
    assert push_resp.json()["status"] == "registered"
    assert "arn:aws:sns:" in push_resp.json()["snsEndpointArn"]

    # Resolve Emergency Deep Link
    dl_emg = client.get(
        "/api/v1/mobile/deep-link/resolve?uri=epo-caregiver://emergency/EMG-9041&household_id=hh-trivandrum",
        headers=headers,
    )
    assert dl_emg.status_code == 200
    assert dl_emg.json()["resolvedScreen"] == "11_EmergencyResponse"
    assert dl_emg.json()["emergencyAlert"] is not None

    # Resolve Fall Event Deep Link
    dl_fall = client.get(
        "/api/v1/mobile/deep-link/resolve?uri=epo-caregiver://fall/FALL-10293&household_id=hh-trivandrum",
        headers=headers,
    )
    assert dl_fall.status_code == 200
    assert dl_fall.json()["resolvedScreen"] == "10_FallAlerts"
    assert dl_fall.json()["fallEvent"]["id"] == "FALL-10293"


def test_04_aws_terraform_iac_and_mobile_18_screens_completeness() -> None:
    """Verifies Terraform IaC resources, dev/staging/prod configs, CI/CD workflow, and all 18 mobile screens."""
    tf_main = (ROOT_DIR / "infra" / "terraform" / "main.tf").read_text(encoding="utf-8")
    required_tf_resources = [
        "aws_kms_key",
        "aws_secretsmanager_secret",
        "aws_cognito_user_pool",
        "aws_dynamodb_table",
        "aws_s3_bucket",
        "aws_sqs_queue",
        "aws_iot_thing_type",
        "aws_iot_policy",
        "aws_iot_topic_rule",
        "aws_db_instance",
        "aws_lambda_function",
        "aws_apigatewayv2_api",
        "aws_sns_topic",
        "aws_cloudwatch_event_bus",
        "aws_wafv2_web_acl",
        "aws_cloudfront_distribution",
        "aws_cloudwatch_metric_alarm",
        "aws_cloudtrail",
    ]
    for res_type in required_tf_resources:
        assert res_type in tf_main, f"Missing Terraform resource {res_type} in main.tf"

    # Verify dev.tfvars has cost guard active (`enable_expensive_resources = false`)
    dev_tfvars = (ROOT_DIR / "infra" / "terraform" / "environments" / "dev.tfvars").read_text(encoding="utf-8")
    assert "enable_expensive_resources  = false" in dev_tfvars

    # Verify all 18 mobile screens exist in MobileScreens.tsx
    mobile_screens_src = (ROOT_DIR / "mobile" / "src" / "screens" / "MobileScreens.tsx").read_text(encoding="utf-8")
    expected_screen_ids = [
        "1_Splash",
        "2_Onboarding",
        "3_Login",
        "4_Registration",
        "5_HouseholdCreation",
        "6_DevicePairing",
        "7_HomeDashboard",
        "8_ResidentProfiles",
        "9_LiveMonitoring",
        "10_FallAlerts",
        "11_EmergencyResponse",
        "12_ActivityHistory",
        "13_Analytics",
        "14_CaregiverManagement",
        "15_Notifications",
        "16_Subscription",
        "17_Settings",
        "18_Support",
    ]
    for scr_id in expected_screen_ids:
        assert scr_id in mobile_screens_src, f"Missing mobile screen {scr_id} in MobileScreens.tsx"

    # Verify GitHub Actions CI/CD workflow exists
    ci_workflow = ROOT_DIR / ".github" / "workflows" / "ci-cd-pipeline.yml"
    assert ci_workflow.exists()
