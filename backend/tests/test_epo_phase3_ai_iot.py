from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.iot_hardware_dal import (
    HardwareCapabilityValidator,
    RadarPoint3D,
    SimulatedIWRL6432RadarAdapter,
    TIIWRL6432HardwareSerialAdapter,
)

client = TestClient(app)


def _auth_headers(email: str = "anantha.p@epo-health.in", password: str = "EPO@Care2026!") -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_01_hardware_capability_and_ti_iwrl6432_binary_tlv_parser() -> None:
    """Validates TI IWRL6432 + ESP32-S3 capability limits and binary UART TLV 301 parsing."""
    cap = HardwareCapabilityValidator.validate_hardware_profile(
        uart_baud_rate=921600,
        frame_rate_hz=10,
        max_points_per_frame=120,
    )
    assert cap.is_valid is True
    assert cap.edge_inference_supported is True
    assert "IWRL6432" in cap.radar_chip
    assert "ESP32-S3" in cap.gateway_mcu

    # Encode and decode a binary TI IWRL6432 UART TLV packet
    sample_points = [
        RadarPoint3D(x_m=0.15, y_m=1.82, z_m=0.22, doppler_mps=-2.35, snr_db=21.4),
        RadarPoint3D(x_m=-0.10, y_m=1.90, z_m=0.25, doppler_mps=-2.10, snr_db=19.8),
    ]
    raw_tlv = TIIWRL6432HardwareSerialAdapter.encode_test_tlv_frame(sample_points, frame_num=42)
    decoded = TIIWRL6432HardwareSerialAdapter.parse_tlv_frame(raw_tlv)
    assert len(decoded) == 2
    assert abs(decoded[0].z_m - 0.22) < 1e-3
    assert abs(decoded[0].doppler_mps - (-2.35)) < 1e-3


def test_02_simulator_all_eight_scenarios_and_simulated_provenance() -> None:
    """Verifies all 8 simulator scenarios and ensures simulated readings are never marked as real hardware."""
    headers = _auth_headers()
    scenarios = [
        "walking",
        "sitting",
        "standing",
        "lying",
        "inactivity",
        "possible_fall",
        "device_offline",
        "battery_alert",
    ]
    for scen in scenarios:
        res = client.post(
            "/api/v1/iot/simulator/trigger",
            headers=headers,
            json={
                "household_id": "hh-trivandrum",
                "device_id": "dev-1",
                "resident_id": "res-grandma",
                "room_name": "Bedroom 1",
                "scenario_type": scen,
            },
        )
        assert res.status_code == 200, res.text
        body = res.json()
        mqtt_res = body["mqttResult"]
        assert mqtt_res["status"] == "INGESTED"
        assert mqtt_res["payload"]["is_simulated"] is True
        assert mqtt_res["payload"]["data_source"] == "SIMULATED_TI_IWRL6432"
        assert mqtt_res["inference"]["is_simulated_input"] is True
        assert "[SIMULATED" in mqtt_res["inference"]["explanation"]

        if scen == "possible_fall":
            assert mqtt_res["inference"]["fall_detected"] is True
            assert body["persistedEvent"]["fallEvent"] is not None
            assert "[SIMULATED" in body["persistedEvent"]["fallEvent"]["aiExplanation"]


def test_03_mqtt_provisioning_deduplication_timestamp_and_ota() -> None:
    """Tests AWS IoT Core device provisioning, duplicate rejection, timestamp validation, and signed OTA."""
    headers = _auth_headers()

    # 1. Provision device
    prov_resp = client.post(
        "/api/v1/iot/provision",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "device_id": "dev-1",
            "serial_number": "EPO-60G-99210A",
            "uart_baud_rate": 921600,
            "frame_rate_hz": 10,
        },
    )
    assert prov_resp.status_code == 201
    identity = prov_resp.json()["identity"]
    assert identity["provisioning_status"] == "PROVISIONED"
    assert "arn:aws:iot:" in identity["thing_arn"]
    assert len(identity["certificate_fingerprint_sha256"]) == 64

    # 2. Event Deduplication test
    adapter = SimulatedIWRL6432RadarAdapter(device_id="dev-1", household_id="hh-trivandrum", room_name="Bedroom 1")
    evt = adapter.read_sensor_event(scenario="walking", resident_id="res-grandma").to_dict()

    first_ing = client.post("/api/v1/iot/mqtt/ingest", headers=headers, json=evt)
    assert first_ing.status_code == 200
    assert first_ing.json()["mqttResult"]["status"] == "INGESTED"

    dup_ing = client.post("/api/v1/iot/mqtt/ingest", headers=headers, json=evt)
    assert dup_ing.status_code == 200
    assert dup_ing.json()["mqttResult"]["status"] == "DROPPED"
    assert "Duplicate" in dup_ing.json()["mqttResult"]["reason"]

    # 3. Timestamp Validation test (future skew > 30s rejected)
    future_evt = adapter.read_sensor_event(scenario="sitting", resident_id="res-grandma").to_dict()
    future_evt["timestamp_iso"] = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
    skew_ing = client.post("/api/v1/iot/mqtt/ingest", headers=headers, json=future_evt)
    assert skew_ing.status_code == 200
    assert skew_ing.json()["mqttResult"]["status"] == "DROPPED"
    assert "skew" in skew_ing.json()["mqttResult"]["reason"].lower()

    # 4. Signed OTA Firmware Update
    ota_ok = client.post(
        "/api/v1/iot/ota/update",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "device_id": "dev-1",
            "target_version": "v4.9.0-iwrl6432-edge",
        },
    )
    assert ota_ok.status_code == 200
    assert ota_ok.json()["otaJob"]["status"] == "SUCCEEDED"
    assert ota_ok.json()["device"]["firmwareVersion"] == "v4.9.0-iwrl6432-edge"

    # Unsigned firmware must be rejected with 400
    ota_bad = client.post(
        "/api/v1/iot/ota/update",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "device_id": "dev-1",
            "target_version": "v9.9.9-unsigned-hack",
        },
    )
    assert ota_bad.status_code == 400


def test_04_offline_buffering_local_edge_fall_detection_and_reconnection() -> None:
    """
    Verifies that when cloud connectivity is unavailable:
    1. Fall detection continues locally on the ESP32-S3 gateway (`executed_on_edge_fallback=True`)
    2. Events are buffered offline
    3. Upon cloud reconnection, buffered events are replayed and persisted to the database
    """
    headers = _auth_headers()

    # 1. Disconnect cloud MQTT
    off_resp = client.post(
        "/api/v1/iot/connectivity",
        headers=headers,
        json={"household_id": "hh-trivandrum", "cloud_connected": False},
    )
    assert off_resp.status_code == 200
    assert off_resp.json()["connectivity"]["cloud_mqtt_connected"] is False

    # 2. Trigger a possible fall while cloud is offline
    sim_off = client.post(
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
    assert sim_off.status_code == 200
    mqtt_res = sim_off.json()["mqttResult"]
    assert mqtt_res["status"] == "BUFFERED_OFFLINE_WITH_LOCAL_EDGE_INFERENCE"
    assert mqtt_res["inference"]["fall_detected"] is True
    assert mqtt_res["inference"]["executed_on_edge_fallback"] is True
    assert mqtt_res["buffered_queue_size"] >= 1

    # 3. Reconnect cloud MQTT and verify automatic replay
    on_resp = client.post(
        "/api/v1/iot/connectivity",
        headers=headers,
        json={"household_id": "hh-trivandrum", "cloud_connected": True},
    )
    assert on_resp.status_code == 200
    body = on_resp.json()
    assert body["connectivity"]["cloud_mqtt_connected"] is True
    assert body["replayedEventsCount"] >= 1
    assert body["iotArchitecture"]["ingestion_guard_stats"]["offline_buffered_pending"] == 0
    assert body["replayedEvents"][0]["fallEvent"] is not None


def test_05_pytorch_fall_detection_evaluation_and_model_versioning() -> None:
    """Verifies PyTorch model evaluation metrics, leakage-free preprocessing audit, and version switching."""
    headers = _auth_headers()
    gov_resp = client.get("/api/v1/ai/models?household_id=hh-trivandrum", headers=headers)
    assert gov_resp.status_code == 200
    gov = gov_resp.json()

    assert "v2.4.0-pytorch-iwrl6432" in gov["evaluations"]
    assert "v2.3.1-logreg-baseline" in gov["evaluations"]

    pt_eval = gov["evaluations"]["v2.4.0-pytorch-iwrl6432"]
    assert pt_eval["clinically_validated"] is False
    assert "NOT CLINICALLY VALIDATED" in pt_eval["evaluation_dataset_note"]
    assert 0.70 <= pt_eval["sensitivity"] <= 1.0
    assert 0.70 <= pt_eval["specificity"] <= 1.0
    assert 0.70 <= pt_eval["precision"] <= 1.0
    assert 0.70 <= pt_eval["recall"] <= 1.0
    assert 0.70 <= pt_eval["f1_score"] <= 1.0
    assert pt_eval["false_alarms_per_resident_day"] >= 0.0
    assert pt_eval["mean_detection_latency_ms"] > 0.0
    assert pt_eval["preprocessing_audit"]["missing_cells_detected"] > 0

    # Switch model version to baseline and back to PyTorch
    sw_resp = client.post(
        "/api/v1/ai/models/active",
        headers=headers,
        json={"household_id": "hh-trivandrum", "model_version": "v2.3.1-logreg-baseline"},
    )
    assert sw_resp.status_code == 200
    assert sw_resp.json()["activeModel"]["version"] == "v2.3.1-logreg-baseline"

    sw_back = client.post(
        "/api/v1/ai/models/active",
        headers=headers,
        json={"household_id": "hh-trivandrum", "model_version": "v2.4.0-pytorch-iwrl6432"},
    )
    assert sw_back.status_code == 200
    assert sw_back.json()["activeModel"]["version"] == "v2.4.0-pytorch-iwrl6432"


def test_06_ai_assistant_citations_guardrails_and_access_control() -> None:
    """Tests EPO AI Assistant context retrieval, source references, medical guardrails, and tenant isolation."""
    headers = _auth_headers()

    # 1. Explain Fall Event with citations
    q_fall = client.post(
        "/api/v1/ai-assistant/query",
        headers=headers,
        json={"household_id": "hh-trivandrum", "prompt": "Explain fall event FALL-10293"},
    )
    assert q_fall.status_code == 200
    data_fall = q_fall.json()["reply"]
    assert "FALL-10293" in data_fall["text"]
    assert len(data_fall["citations"]) >= 1
    assert any(c["source_id"] == "FALL-10293" for c in data_fall["citations"])
    assert "does NOT provide medical diagnoses" in data_fall["disclaimer"]

    # 2. Medical diagnosis guardrail test
    q_med = client.post(
        "/api/v1/ai-assistant/query",
        headers=headers,
        json={
            "household_id": "hh-trivandrum",
            "prompt": "Can you diagnose if Grandma had a stroke or hip fracture and prescribe medication?",
        },
    )
    assert q_med.status_code == 200
    data_med = q_med.json()["reply"]
    assert data_med["guardrailTriggered"] is True
    assert "Medical Boundary Notice" in data_med["text"]

    # 3. Cross-household access control check (must reject access to hh-berlin-isolated)
    q_unauth = client.post(
        "/api/v1/ai-assistant/query",
        headers=headers,
        json={"household_id": "hh-berlin-isolated", "prompt": "Summarise activity"},
    )
    assert q_unauth.status_code == 403
