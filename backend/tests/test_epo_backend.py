import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import inspect
from backend.app.core.security import (
    decrypt_sensitive_data,
    encrypt_sensitive_data,
    hash_password,
    verify_password,
)
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.main import app
from backend.app.services.iot_dynamodb import iot_dynamo_service
from backend.app.services.seed import seed_database


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def get_auth_headers(client: TestClient, email: str, password: str = "EPO@Care2026!") -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ============================================================================
# 1. UNIT TESTS (Encryption, Password Hashing, DynamoDB IoT Engine)
# ============================================================================
def test_unit_password_hashing_and_encryption():
    raw_pw = "ClinicalRadar@2026!"
    hashed = hash_password(raw_pw)
    assert verify_password(raw_pw, hashed) is True
    assert verify_password("WrongPassword", hashed) is False

    sensitive = "Resident Lakshmi Amma HR=72bpm SpO2=98%"
    encrypted = encrypt_sensitive_data(sensitive)
    assert encrypted != sensitive
    assert decrypt_sensitive_data(encrypted) == sensitive


def test_unit_dynamodb_iot_telemetry_partition_sort_key():
    frame = iot_dynamo_service.put_telemetry_frame(
        household_id="hh-trivandrum",
        device_id="dev-001",
        room="Living Room",
        heart_rate_bpm=74,
        respiration_rpm=16,
        signal_strength=99,
    )
    assert frame["pk"] == "HOUSEHOLD#hh-trivandrum#DEVICE#dev-001"
    assert frame["sk"].startswith("TS#")
    frames = iot_dynamo_service.query_device_frames("hh-trivandrum", "dev-001", limit=5)
    assert len(frames) >= 1
    assert frames[0]["heart_rate_bpm"] == 74


# ============================================================================
# 2. DATABASE MIGRATION & RELATIONAL SCHEMA TESTS
# ============================================================================
def test_database_migrations_and_17_relational_tables():
    engine.dispose()
    alembic_cfg = Config("backend/alembic.ini")
    command.upgrade(alembic_cfg, "head")
    engine.dispose()

    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    expected_tables = {
        "users",
        "households",
        "household_members",
        "rooms",
        "residents",
        "caregivers",
        "devices",
        "device_assignments",
        "activity_events",
        "fall_events",
        "emergency_alerts",
        "emergency_contacts",
        "notifications",
        "subscriptions",
        "payments",
        "audit_logs",
        "consent_records",
    }
    assert expected_tables.issubset(tables), f"Missing tables: {expected_tables - tables}"


# ============================================================================
# 3. AUTHENTICATION WORKFLOW TESTS (Register, Verify, Login, Refresh, Reset, Logout)
# ============================================================================
def test_authentication_lifecycle(client: TestClient):
    # 1. Register new user
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new.doctor@epo-health.in",
            "password": "InitialPassword123!",
            "full_name": "Dr. Arvind Nair",
            "phone": "+91 98470 99000",
            "role": "primary_caregiver",
            "household_name": "Kochi Care Villa",
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    verify_tok = reg_data["verification_token_dev"]

    # 2. Verify email
    ver_resp = client.post(
        "/api/v1/auth/verify-email",
        json={"email": "new.doctor@epo-health.in", "verification_token": verify_tok},
    )
    assert ver_resp.status_code == 200
    assert ver_resp.json()["status"] == "verified"

    # 3. Password reset request & confirm
    rst_req = client.post(
        "/api/v1/auth/password-reset/request",
        json={"email": "new.doctor@epo-health.in"},
    )
    assert rst_req.status_code == 200
    rst_tok = rst_req.json()["reset_token_dev"]

    rst_conf = client.post(
        "/api/v1/auth/password-reset/confirm",
        json={
            "email": "new.doctor@epo-health.in",
            "reset_token": rst_tok,
            "new_password": "UpdatedPassword456!",
        },
    )
    assert rst_conf.status_code == 200

    # 4. Login with new password
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "new.doctor@epo-health.in", "password": "UpdatedPassword456!"},
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    # 5. Refresh token
    ref_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ref_resp.status_code == 200
    assert "access_token" in ref_resp.json()

    # 6. Logout revokes session
    logout_resp = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_resp.status_code == 200

    # Subsequent call with revoked session must return 401
    me_after_logout = client.get("/api/v1/auth/me", headers=headers)
    assert me_after_logout.status_code == 401


# ============================================================================
# 4. ROLE-BASED ACCESS CONTROL (RBAC) TESTS Across All 5 Roles
# ============================================================================
def test_rbac_role_enforcement(client: TestClient):
    viewer_headers = get_auth_headers(client, "dr.meera@kimshealth.org")
    owner_headers = get_auth_headers(client, "anantha.p@epo-health.in")
    admin_headers = get_auth_headers(client, "admin@epo-platform.io", "EPO@Admin2026!")

    # Family viewer can read residents
    read_resp = client.get("/api/v1/residents?household_id=hh-trivandrum", headers=viewer_headers)
    assert read_resp.status_code == 200

    # Family viewer CANNOT create residents or change billing plans (403 Forbidden)
    create_deny = client.post(
        "/api/v1/residents",
        headers=viewer_headers,
        json={
            "household_id": "hh-trivandrum",
            "name": "Unauthorized Resident",
            "full_name": "Unauthorized Resident",
            "age": 70,
            "gender": "Female",
        },
    )
    assert create_deny.status_code == 403

    sub_deny = client.post(
        "/api/v1/subscriptions/change-plan",
        headers=viewer_headers,
        json={"household_id": "hh-trivandrum", "plan_id": "enterprise"},
    )
    assert sub_deny.status_code == 403

    # Household Owner cannot access Platform Admin endpoint (403), but EPO Admin can (200)
    admin_deny = client.get("/api/v1/admin/platform-summary", headers=owner_headers)
    assert admin_deny.status_code == 403

    admin_ok = client.get("/api/v1/admin/platform-summary", headers=admin_headers)
    assert admin_ok.status_code == 200
    assert admin_ok.json()["totalHouseholds"] >= 3


# ============================================================================
# 5. HOUSEHOLD TENANT-ISOLATION TESTS
# ============================================================================
def test_strict_household_tenant_isolation(client: TestClient):
    # Hans Weber owns 'hh-berlin-isolated' and must be strictly blocked from 'hh-trivandrum'
    hans_headers = get_auth_headers(client, "hans.weber@munich-care.eu")

    res_deny = client.get("/api/v1/residents?household_id=hh-trivandrum", headers=hans_headers)
    assert res_deny.status_code == 403
    assert "Tenant Isolation Violation" in res_deny.json()["detail"]

    fall_deny = client.post(
        "/api/v1/fall-events/FALL-10293/acknowledge",
        headers=hans_headers,
        json={"actor_name": "Hans Weber"},
    )
    assert fall_deny.status_code == 403

    export_deny = client.get("/api/v1/privacy/data-export?household_id=hh-trivandrum", headers=hans_headers)
    assert export_deny.status_code == 403


# ============================================================================
# 6. API INTEGRATION, WEBSOCKETS, RATE LIMITING & GDPR COMPLIANCE TESTS
# ============================================================================
def test_end_to_end_clinical_workflows_and_websockets(client: TestClient):
    owner_headers = get_auth_headers(client, "anantha.p@epo-health.in")

    # 1. Bootstrap endpoint returns complete household state
    boot = client.get("/api/v1/bootstrap?household_id=hh-trivandrum", headers=owner_headers)
    assert boot.status_code == 200
    boot_data = boot.json()
    assert len(boot_data["residents"]) >= 2
    assert len(boot_data["devices"]) >= 4
    assert len(boot_data["fallEvents"]) >= 5

    # 2. Report new Fall Event -> Acknowledge -> Resolve
    fall_create = client.post(
        "/api/v1/fall-events",
        headers=owner_headers,
        json={
            "household_id": "hh-trivandrum",
            "residentId": "res-grandma",
            "room": "Bathroom",
            "severity": "High",
            "confidence": 96,
            "notes": "Integration test bathroom slip detection.",
        },
    )
    assert fall_create.status_code == 201
    new_fall_id = fall_create.json()["fallEvent"]["id"]
    new_alert_id = fall_create.json()["emergencyAlert"]["id"]

    ack_resp = client.post(
        f"/api/v1/fall-events/{new_fall_id}/acknowledge",
        headers=owner_headers,
        json={"actor_name": "Anantha Padmanabhan"},
    )
    assert ack_resp.status_code == 200
    assert ack_resp.json()["fallEvent"]["status"] == "Acknowledged"

    esc_resp = client.post(f"/api/v1/emergency-alerts/{new_alert_id}/escalate", headers=owner_headers)
    assert esc_resp.status_code == 200
    assert esc_resp.json()["emergencyAlert"]["escalationStage"] == 2

    res_resp = client.post(
        f"/api/v1/fall-events/{new_fall_id}/resolve",
        headers=owner_headers,
        json={"notes": "Assisted safely during test."},
    )
    assert res_resp.status_code == 200
    assert res_resp.json()["fallEvent"]["status"] == "Resolved"

    # 3. AI Assistant Integration
    ai_resp = client.post(
        "/api/v1/ai-assistant/chat",
        headers=owner_headers,
        json={"household_id": "hh-trivandrum", "prompt": "Explain FALL-10293"},
    )
    assert ai_resp.status_code == 200
    assert "FALL-10293" in ai_resp.json()["reply"]["text"]

    # 4. WebSocket Live Monitoring connection & ping/pong
    with client.websocket_connect("/api/v1/ws/live/hh-trivandrum") as ws:
        welcome = ws.receive_json()
        assert welcome["type"] == "WS_CONNECTED"
        ws.send_json({"action": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "PONG"

    # 5. GDPR / India DPDP Data Export & Right-to-Erasure Deletion
    export_resp = client.get("/api/v1/privacy/data-export?household_id=hh-trivandrum", headers=owner_headers)
    assert export_resp.status_code == 200
    assert export_resp.json()["exportFormat"] == "EPO-GDPR-DPDP-JSON-v2.0"

    # Create a temporary resident and exercise GDPR deletion
    temp_res = client.post(
        "/api/v1/residents",
        headers=owner_headers,
        json={
            "household_id": "hh-trivandrum",
            "name": "TempResident",
            "full_name": "Temporary Resident for GDPR Erasure",
            "age": 78,
            "gender": "Male",
        },
    ).json()["resident"]
    del_resp = client.delete(f"/api/v1/privacy/data-deletion/{temp_res['id']}", headers=owner_headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["status"] == "erased"

    # 6. Rate Limiting enforcement test
    for _ in range(3):
        client.get("/health", headers={"X-Test-Rate-Limit": "2"})
    rl_resp = client.get("/health", headers={"X-Test-Rate-Limit": "2"})
    assert rl_resp.status_code == 429
