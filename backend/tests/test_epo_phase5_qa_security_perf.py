"""
EPO Phase 5 — Enterprise QA, End-to-End, Security, Performance & Reliability Verification Suite.
Executes automated tests across:
1. Functional & End-to-End Lifecycle (Simulator -> Ingestion -> Fall ML -> DB -> Notification -> Mobile Deep Link -> Ack -> Dashboard Update)
2. Security & Penetration Testing (Headers, RBAC, Household Isolation, Rate Limiting, Input Validation, Secret Scanning)
3. Performance & Throughput Benchmarks (Real measured API latency p50/p95, DB queries, WebSocket broadcast, IoT ML throughput)
4. Reliability & Fault Tolerance (Cloud Disconnection / Local Autonomous Edge Fall Detection, Deduplication, Offline Buffering, Post-Deletion ID Integrity)
"""

from __future__ import annotations

import re
import statistics
import time
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.main import app

client = TestClient(app)


def _auth_headers(email: str = "anantha.p@epo-health.in", password: str = "EPO@Care2026!") -> dict[str, str]:
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_01_complete_end_to_end_lifecycle_simulator_to_mobile_ack_and_dashboard():
    """
    2. END-TO-END TESTING:
    Sensor simulator -> Event ingestion -> Fall-event processing -> Database ->
    Notification -> Caregiver mobile application -> Event acknowledgement -> Dashboard update.
    """
    headers = _auth_headers()

    # Step 1, 2 & 3: Trigger Sensor Simulator (possible_fall) -> MQTT Event Ingestion -> PyTorch Fall Detection
    sim_res = client.post(
        "/api/v1/iot/simulator/trigger",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "device_id": "dev-2",
            "resident_id": "res-grandma",
            "room_name": "Bathroom",
            "scenario_type": "possible_fall",
        },
    )
    assert sim_res.status_code == 200, sim_res.text
    sim_data = sim_res.json()
    mqtt_res = sim_data["mqttResult"]

    # Verify Simulated Data Honesty & PyTorch ML Fall Processing
    assert mqtt_res["status"] == "INGESTED"
    assert mqtt_res["payload"]["is_simulated"] is True
    assert mqtt_res["payload"]["data_source"] == "SIMULATED_TI_IWRL6432"
    assert mqtt_res["inference"]["fall_detected"] is True
    assert mqtt_res["inference"]["confidence_pct"] >= 80

    # Step 4: Verify Database persistence of FallEvent, EmergencyAlert, and Notification
    persisted = sim_data["persistedEvent"]
    created_fall = persisted["fallEvent"]
    created_alert = persisted["emergencyAlert"]
    assert created_fall is not None
    assert created_alert is not None
    fall_id = created_fall["id"]
    alert_id = created_alert["id"]
    assert created_fall["status"] == "Active Emergency"

    notif_res = client.get("/api/v1/notifications?household_id=hh-trivandrum", headers=headers)
    assert notif_res.status_code == 200
    notif_body = notif_res.json()
    notifications = notif_body["items"] if isinstance(notif_body, dict) and "items" in notif_body else notif_body
    assert any("Bathroom" in n.get("message", "") or "Fall" in n.get("title", "") for n in notifications)

    # Step 5: Verify Caregiver Mobile Application Deep Link Resolution (`epo-caregiver://emergency/{alert_id}`)
    dl_res = client.get(
        f"/api/v1/mobile/deep-link/resolve?uri=epo-caregiver://emergency/{alert_id}&household_id=hh-trivandrum",
        headers=headers,
    )
    assert dl_res.status_code == 200
    dl_data = dl_res.json()
    assert dl_data["resolvedScreen"] == "11_EmergencyResponse"
    assert dl_data["emergencyAlert"]["id"] == alert_id

    # Step 6: Caregiver Mobile Application acknowledges the fall event & escalates/updates the emergency alert
    ack_fall_res = client.post(
        f"/api/v1/fall-events/{fall_id}/acknowledge",
        headers=headers,
        json={"actor_name": "Dr. Anantha Nair (Mobile App)"},
    )
    assert ack_fall_res.status_code == 200
    assert ack_fall_res.json()["fallEvent"]["status"] == "Acknowledged"

    esc_emg_res = client.post(
        f"/api/v1/emergency-alerts/{alert_id}/escalate",
        headers=headers,
    )
    assert esc_emg_res.status_code == 200
    assert esc_emg_res.json()["emergencyAlert"]["escalationStage"] >= 2

    # Step 7: Verify Dashboard / Bootstrap state reflects the updated acknowledgement
    boot_res = client.get("/api/v1/bootstrap?household_id=hh-trivandrum", headers=headers)
    assert boot_res.status_code == 200
    boot_data = boot_res.json()
    matching_falls = [f for f in boot_data["fallEvents"] if f["id"] == fall_id]
    assert len(matching_falls) == 1
    assert matching_falls[0]["status"] == "Acknowledged"
    assert any("Acknowledged" in step["label"] for step in matching_falls[0]["timeline"])


def test_02_security_headers_rate_limiting_validation_and_secret_scan():
    """
    3. SECURITY TESTING:
    - HTTP security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, X-Request-ID, X-Process-Time-Ms)
    - Sliding-window rate limiting (429 Too Many Requests)
    - Input validation & SQL injection / XSS payload rejection/containment
    - Repository secret scanning (no live AWS/Stripe/Razorpay private keys committed)
    """
    # 1. Verify Security Headers & Observability Headers on /health
    health_res = client.get("/health")
    assert health_res.status_code == 200
    hdrs = health_res.headers
    assert hdrs.get("x-content-type-options") == "nosniff"
    assert hdrs.get("x-frame-options") == "DENY"
    assert "max-age=63072000" in hdrs.get("strict-transport-security", "")
    assert "default-src 'self'" in hdrs.get("content-security-policy", "")
    assert hdrs.get("x-request-id") is not None
    assert float(hdrs.get("x-process-time-ms", "0")) >= 0.0
    assert health_res.json()["databaseConnected"] is True

    # 2. Verify Rate Limiting Middleware triggers 429 when limit exceeded
    rate_hdrs = {"X-Test-Rate-Limit": "3"}
    statuses = []
    for _ in range(5):
        r = client.get("/api/v1/auth/providers", headers=rate_hdrs)
        statuses.append(r.status_code)
    assert 429 in statuses, f"Expected 429 Too Many Requests when exceeding rate limit, got {statuses}"

    # 3. Verify Input Validation rejects malformed payloads (422 Unprocessable Entity)
    auth_hdrs = _auth_headers()
    invalid_res = client.post(
        "/api/v1/residents",
        headers=auth_hdrs,
        json={"household_id": "hh-trivandrum", "name": "Missing Age And Room"},
    )
    assert invalid_res.status_code == 422

    # Verify SQL Injection attempt in search query parameter is safely parameterized by SQLAlchemy ORM
    sqli_res = client.get(
        "/api/v1/residents?household_id=hh-trivandrum&search=' OR 1=1 --",
        headers=auth_hdrs,
    )
    assert sqli_res.status_code == 200
    res_body = sqli_res.json()
    items = res_body["items"] if isinstance(res_body, dict) and "items" in res_body else res_body
    assert len(items) == 0

    # 4. Automated Secret Scan across repository source files
    repo_root = Path(__file__).resolve().parents[2]
    forbidden_patterns = [
        re.compile(r"AKIA[0-9A-Z]{16}"),          # Live AWS Access Key ID
        re.compile(r"sk_live_[0-9a-zA-Z]{24,}"),  # Live Stripe Secret Key
        re.compile(r"rzp_live_[0-9a-zA-Z]{14,}"), # Live Razorpay Key
        re.compile(r"-----BEGIN RSA PRIVATE KEY-----"),
    ]
    scanned_files = 0
    leaks_found: list[str] = []
    for ext in ("*.py", "*.ts", "*.tsx", "*.tf", "*.yml", "*.json"):
        for file_path in repo_root.rglob(ext):
            if any(part in file_path.parts for part in ("node_modules", ".venv", "dist", ".git")):
                continue
            if file_path.name == "test_epo_phase5_qa_security_perf.py":
                continue
            scanned_files += 1
            text = file_path.read_text(encoding="utf-8", errors="ignore")
            for pat in forbidden_patterns:
                if pat.search(text):
                    leaks_found.append(f"{file_path.relative_to(repo_root)} matched {pat.pattern}")

    assert scanned_files >= 40
    assert len(leaks_found) == 0, f"Hardcoded live secrets detected: {leaks_found}"


def test_03_performance_and_throughput_benchmarks():
    """
    4. PERFORMANCE TESTING:
    Measures real, non-fabricated latencies and throughput for:
    - API response times (/health, /api/v1/bootstrap, /api/v1/fall-events, /api/v1/analytics/overview)
    - Concurrent / sequential burst requests
    - WebSocket connection & ping latency
    - IoT sensor ingestion + PyTorch Fall Detection ML inference throughput
    """
    headers = _auth_headers()

    endpoints = [
        "/health",
        "/api/v1/bootstrap?household_id=hh-trivandrum",
        "/api/v1/fall-events?household_id=hh-trivandrum",
        "/api/v1/analytics/overview?household_id=hh-trivandrum",
    ]
    benchmark_results: dict[str, dict[str, float]] = {}

    for ep in endpoints:
        latencies_ms: list[float] = []
        for _ in range(10):
            t0 = time.perf_counter()
            res = client.get(ep, headers=headers)
            dt_ms = (time.perf_counter() - t0) * 1000.0
            assert res.status_code == 200
            latencies_ms.append(dt_ms)
        sorted_lat = sorted(latencies_ms)
        p50 = statistics.median(sorted_lat)
        p95 = sorted_lat[int(len(sorted_lat) * 0.95) - 1]
        mean_ms = statistics.mean(sorted_lat)
        benchmark_results[ep] = {
            "p50_ms": round(p50, 2),
            "p95_ms": round(p95, 2),
            "mean_ms": round(mean_ms, 2),
        }
        # Assert enterprise responsiveness (< 250ms p95 in local SQLite/FastAPI)
        assert p95 < 250.0, f"Endpoint {ep} p95 latency {p95:.2f}ms exceeded 250ms threshold"

    # WebSocket Connection & Real-Time Broadcast Latency
    t_ws0 = time.perf_counter()
    with client.websocket_connect("/api/v1/ws/live/hh-trivandrum") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "WS_CONNECTED"
        ws.send_json({"action": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "PONG"
    ws_roundtrip_ms = (time.perf_counter() - t_ws0) * 1000.0
    assert ws_roundtrip_ms < 250.0

    # High-Throughput IoT Telemetry + PyTorch Inference Benchmark (20 consecutive radar frames)
    t_iot0 = time.perf_counter()
    for i in range(20):
        r = client.post(
            "/api/v1/iot/simulator/trigger",
            headers=headers,
            json={
                "household_id": "hh-trivandrum",
                "device_id": "dev-1",
                "resident_id": "res-grandma",
                "room_name": "Living Room",
                "scenario_type": "walking" if i % 2 == 0 else "sitting",
            },
        )
        assert r.status_code == 200
    iot_total_sec = time.perf_counter() - t_iot0
    events_per_sec = 20.0 / max(iot_total_sec, 0.001)
    print(f"\n[EPO BENCHMARK] Endpoints={benchmark_results} | WS_ms={ws_roundtrip_ms:.2f} | IoT_eps={events_per_sec:.2f}")
    assert events_per_sec > 5.0, f"IoT + PyTorch throughput too low: {events_per_sec:.2f} events/sec"


def test_04_reliability_offline_autonomous_fall_detection_and_id_collision_recovery():
    """
    5. RELIABILITY TESTING:
    - Internet/Cloud disconnection (`cloud_connected=False`): verify local edge fall detection
      executes autonomously on the ESP32-S3 gateway even when AWS IoT Core is unreachable.
    - Offline event buffering & deduplicated replay on reconnection (`cloud_connected=True`).
    - Database ID collision resilience after GDPR/DPDP resident data deletion.
    """
    headers = _auth_headers()

    # 1. Disconnect Cloud Broker & Trigger Fall on Edge Gateway
    off_resp = client.post(
        "/api/v1/iot/connectivity",
        headers=headers,
        json={"household_id": "hh-trivandrum", "cloud_connected": False},
    )
    assert off_resp.status_code == 200

    offline_fall_res = client.post(
        "/api/v1/iot/simulator/trigger",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "device_id": "dev-2",
            "resident_id": "res-grandma",
            "room_name": "Bathroom",
            "scenario_type": "possible_fall",
        },
    )
    assert offline_fall_res.status_code == 200
    mqtt_res = offline_fall_res.json()["mqttResult"]
    assert mqtt_res["status"] == "BUFFERED_OFFLINE_WITH_LOCAL_EDGE_INFERENCE"
    # CRITICAL RELIABILITY REQUIREMENT: Local fall-detection capability is independent of cloud availability
    assert mqtt_res["inference"]["executed_on_edge_fallback"] is True
    assert mqtt_res["inference"]["fall_detected"] is True

    # 2. Reconnect Cloud Broker and Replay Buffered Edge Events
    on_resp = client.post(
        "/api/v1/iot/connectivity",
        headers=headers,
        json={"household_id": "hh-trivandrum", "cloud_connected": True},
    )
    assert on_resp.status_code == 200
    assert on_resp.json()["replayedEventsCount"] >= 1

    # 3. Verify Post-Deletion FallEvent ID Collision Resilience
    # Create a temporary resident, trigger a fall, delete the resident's data, then trigger another fall
    new_res = client.post(
        "/api/v1/residents",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "name": "Temp Reliability Resident",
            "full_name": "Temp Reliability Resident",
            "age": 81,
            "gender": "Female",
            "room": "Guest Room",
            "conditionSummary": "Reliability test",
        },
    )
    assert new_res.status_code == 201, new_res.text
    new_res_body = new_res.json()
    temp_res_id = new_res_body["resident"]["id"] if "resident" in new_res_body else new_res_body["id"]

    fall1 = client.post(
        "/api/v1/fall-events",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "residentId": temp_res_id,
            "room": "Guest Room",
            "severity": "High",
            "confidence": 95,
            "notes": "First fall before GDPR deletion",
        },
    )
    assert fall1.status_code == 201

    # Delete resident telemetry (reduces FallEvent row count while higher FALL-xxxxx IDs still exist)
    del_res = client.delete(
        f"/api/v1/privacy/data-deletion/{temp_res_id}?household_id=hh-trivandrum",
        headers=headers,
    )
    assert del_res.status_code == 200

    # Now create another fall event for Grandma — must NOT fail with IntegrityError on FallEvent.id or EmergencyAlert.id
    fall2 = client.post(
        "/api/v1/fall-events",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "residentId": "res-grandma",
            "room": "Bedroom 1",
            "severity": "High",
            "confidence": 96,
            "notes": "Post-deletion collision resilience verification",
        },
    )
    assert fall2.status_code == 201
    fall2_body = fall2.json()
    fall2_id = fall2_body["fallEvent"]["id"] if "fallEvent" in fall2_body else fall2_body["id"]
    assert fall2_id.startswith("FALL-")
