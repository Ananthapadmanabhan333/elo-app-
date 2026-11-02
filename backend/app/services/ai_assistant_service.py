from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from backend.app.models.entities import ActivityEvent, Device, FallEvent, Household, Resident, User
from backend.app.services.fall_detection_ml import fall_detection_engine
from backend.app.services.mqtt_iot_core import mqtt_iot_orchestrator

MEDICAL_GUARDRAIL_DISCLAIMER = (
    "NON-CLINICAL SENSOR INSIGHT: EPO AI Assistant analyses 60GHz mmWave radar kinematics and "
    "device telemetry only. It does NOT provide medical diagnoses, clinical prognosis, or "
    "treatment recommendations. Always consult a qualified healthcare professional."
)

DIAGNOSTIC_KEYWORDS = (
    "diagnose",
    "diagnosis",
    "prescribe",
    "medication",
    "dosage",
    "stroke",
    "heart attack",
    "parkinson",
    "fracture",
    "alzheimer",
    "dementia",
    "disease",
    "treatment plan",
)


class EPOAiAssistantService:
    """
    Context-grounded AI Assistant with:
    - Authorised household data retrieval (strictly scoped by `household_id`)
    - Structured source citations (`citations`)
    - Medical safety & non-diagnostic guardrails
    - Support for activity summaries, fall explanations, prolonged inactivity detection,
      device health analysis, and structured shift/household report generation
    """

    @classmethod
    def answer_authorised_query(
        cls,
        db: Session,
        user: User,
        role: str,
        household: Household,
        prompt: str,
    ) -> dict[str, Any]:
        q = prompt.strip().lower()
        hh_id = household.id
        now_time = datetime.now().strftime("%I:%M %p")

        # Retrieve strictly authorised household records
        residents = db.query(Resident).filter(Resident.household_id == hh_id).all()
        falls = (
            db.query(FallEvent)
            .filter(FallEvent.household_id == hh_id)
            .order_by(FallEvent.id.desc())
            .all()
        )
        devices = db.query(Device).filter(Device.household_id == hh_id).all()
        activities = (
            db.query(ActivityEvent)
            .filter(ActivityEvent.household_id == hh_id)
            .order_by(ActivityEvent.created_at.desc())
            .limit(20)
            .all()
        )

        citations: list[dict[str, str]] = []
        guardrail_triggered = any(kw in q for kw in DIAGNOSTIC_KEYWORDS)

        guardrail_prefix = ""
        if guardrail_triggered:
            guardrail_prefix = (
                "Medical Boundary Notice: EPO AI Assistant cannot diagnose medical conditions, "
                "evaluate fractures/neurological diseases, or recommend medications. "
            )

        # 1. Fall Event Explanation
        if "fall" in q or "10293" in q or "explain" in q or "impact" in q:
            matched_fall = next((f for f in falls if f.id.lower() in q), None)
            latest_fall = matched_fall or (falls[0] if falls else None)
            if latest_fall:
                citations.append(
                    {
                        "source_type": "FallEvent",
                        "source_id": latest_fall.id,
                        "label": f"{latest_fall.resident_name} in {latest_fall.room_name} ({latest_fall.full_timestamp})",
                    }
                )
                for dev in devices:
                    if dev.room_name == latest_fall.room_name:
                        citations.append(
                            {
                                "source_type": "Device",
                                "source_id": dev.id,
                                "label": f"{dev.name} ({dev.serial_number}, FW {dev.firmware_version})",
                            }
                        )
                sim_note = (
                    "[SIMULATED SENSOR EVENT]"
                    if "SIMULATED" in (latest_fall.ai_explanation or "").upper()
                    else "[RECORDED RADAR EVENT]"
                )
                header_text = (
                    f"{guardrail_prefix}Radar Kinematic Analysis for {latest_fall.id} "
                    f"({latest_fall.resident_name} in {latest_fall.room_name}) {sim_note}:"
                )
                bullets = [
                    f"Detected at {latest_fall.full_timestamp} with {latest_fall.confidence}% AI confidence ({latest_fall.severity} severity) by model {fall_detection_engine.active_model_version}.",
                    f"60GHz Radar Kinematics: Peak downward impact proxy {latest_fall.impact_velocity_g}g followed by {latest_fall.post_fall_immobility_seconds}s of floor-plane immobility.",
                    latest_fall.ai_explanation,
                    f"Operational Status: {latest_fall.status}. Assigned Responder: {latest_fall.assigned_caregiver_name or 'Anantha Padmanabhan'}.",
                    f"Non-Diagnostic Disclaimer: {MEDICAL_GUARDRAIL_DISCLAIMER}",
                ]
                suggested_actions = [
                    {"label": f"Inspect {latest_fall.id}", "route": f"/fall-events?eventId={latest_fall.id}"},
                    {"label": "Emergency Centre", "route": "/emergency-centre"},
                ]
            else:
                header_text = f"{guardrail_prefix}No fall events are currently recorded in household {household.name}."
                bullets = [f"Non-Diagnostic Disclaimer: {MEDICAL_GUARDRAIL_DISCLAIMER}"]
                suggested_actions = [{"label": "Open Fall Events Log", "route": "/fall-events"}]

        # 2. Prolonged Inactivity Identification
        elif "inactiv" in q or "stationary" in q or "immobile" in q or "still" in q:
            inactive_residents = [
                r for r in residents if r.posture == "Inactivity" or r.inactivity_minutes >= 20
            ]
            inactivity_events = [a for a in activities if a.activity_type.lower() == "inactivity"]
            for r in inactive_residents or residents:
                citations.append(
                    {
                        "source_type": "Resident",
                        "source_id": r.id,
                        "label": f"{r.name} ({r.room_name}, inactivity={r.inactivity_minutes}m)",
                    }
                )
            for ev in inactivity_events[:3]:
                citations.append(
                    {
                        "source_type": "ActivityEvent",
                        "source_id": ev.id,
                        "label": f"{ev.resident_name} in {ev.room_name} ({ev.duration_label})",
                    }
                )
            if inactive_residents:
                header_text = f"{guardrail_prefix}Prolonged Inactivity Assessment for {household.name}:"
                bullets = [
                    f"{r.name} in {r.room_name}: {r.inactivity_minutes} min stationary (Posture: {r.posture}, HR {r.heart_rate} bpm, Resp {r.respiration_rate} rpm)."
                    for r in inactive_residents
                ] + [
                    f"Recent Inactivity Logs: {len(inactivity_events)} stationary window(s) flagged by room-aware threshold rules.",
                    f"Non-Diagnostic Disclaimer: {MEDICAL_GUARDRAIL_DISCLAIMER}",
                ]
            else:
                header_text = f"{guardrail_prefix}No residents currently exceed prolonged inactivity thresholds in {household.name}:"
                bullets = [
                    f"{r.name} ({r.room_name}): {r.inactivity_minutes} min since last posture transition (Posture: {r.posture} — within safe threshold)."
                    for r in residents
                ] + [f"Non-Diagnostic Disclaimer: {MEDICAL_GUARDRAIL_DISCLAIMER}"]
            suggested_actions = [{"label": "Inspect Live Floor Plan", "route": "/live-monitoring"}]

        # 3. Device Health & IoT Architecture Explanation
        elif "device" in q or "offline" in q or "radar" in q or "firmware" in q or "battery" in q or "mqtt" in q or "sensor" in q:
            offline_or_warn = [d for d in devices if d.status != "Online" or (d.battery_level or 100) < 25]
            for d in devices:
                citations.append(
                    {
                        "source_type": "Device",
                        "source_id": d.id,
                        "label": f"{d.name} ({d.serial_number}, {d.status}, FW {d.firmware_version})",
                    }
                )
            iot_state = mqtt_iot_orchestrator.get_iot_architecture_status(hh_id)
            guard_stats = iot_state["ingestion_guard_stats"]
            header_text = (
                f"{guardrail_prefix}All {len(devices)} TI IWRL6432 mmWave radar & ESP32-S3 sensors are Online:"
                if not offline_or_warn
                else f"{guardrail_prefix}{len(offline_or_warn)} device(s) require attention in {household.name}:"
            )
            bullets = [
                f"{d.name} ({d.room_name}, SN {d.serial_number}): {d.status} • Signal {d.signal_strength}% • Battery {d.battery_level}% • Firmware {d.firmware_version}"
                for d in devices
            ] + [
                f"MQTT Cloud Link: {'CONNECTED' if iot_state['broker']['cloud_mqtt_connected'] else 'OFFLINE (Local Edge Autonomous Mode)'} | Pending Offline Buffer: {guard_stats['offline_buffered_pending']} event(s).",
            ]
            suggested_actions = [{"label": "Open Device Diagnostics & OTA", "route": "/devices"}]

        # 4. Generate Shift / Household Report
        elif "week" in q or "report" in q or "shift" in q or "handover" in q or "trend" in q:
            for r in residents:
                citations.append(
                    {
                        "source_type": "Resident",
                        "source_id": r.id,
                        "label": f"{r.name} ({r.posture} in {r.room_name})",
                    }
                )
            for f in falls[:2]:
                citations.append(
                    {
                        "source_type": "FallEvent",
                        "source_id": f.id,
                        "label": f"Fall {f.id} ({f.severity}, {f.status})",
                    }
                )
            online_cnt = sum(1 for d in devices if d.status == "Online")
            unresolved_falls = [f for f in falls if f.status not in ("Resolved", "False Alarm")]
            header_text = f"{guardrail_prefix}Structured Household Care & Sensor Report for {household.name}:"
            bullets = [
                f"Monitored Residents ({len(residents)}): "
                + "; ".join(
                    f"{r.name} ({r.posture} in {r.room_name}, HR {r.heart_rate} bpm, Resp {r.respiration_rate} rpm, Sleep {r.sleep_hours}h)"
                    for r in residents
                ),
                f"Fall Incident Summary: {len(falls)} recorded event(s), {len(unresolved_falls)} active/unacknowledged.",
                f"Activity Transitions Logged: {len(activities)} recent radar posture transitions.",
                f"Hardware Fleet: {online_cnt}/{len(devices)} sensors Online | Active AI Model: {fall_detection_engine.active_model_version}.",
                f"Non-Diagnostic Disclaimer: {MEDICAL_GUARDRAIL_DISCLAIMER}",
            ]
            suggested_actions = [{"label": "View Full Analytics & Export", "route": "/analytics"}]

        # 5. Activity Summary & General Authorised Questions
        else:
            for r in residents:
                citations.append(
                    {
                        "source_type": "Resident",
                        "source_id": r.id,
                        "label": f"{r.name} ({r.posture} in {r.room_name})",
                    }
                )
            for a in activities[:3]:
                citations.append(
                    {
                        "source_type": "ActivityEvent",
                        "source_id": a.id,
                        "label": f"{a.resident_name}: {a.activity_type} in {a.room_name} ({a.time_label})",
                    }
                )
            latest_fall = falls[0] if falls else None
            header_text = f"{guardrail_prefix}Authorised Household Activity Summary for {household.name}:"
            bullets = [
                f"{r.name} ({r.full_name}): Currently {r.posture} in {r.room_name} (Inactivity {r.inactivity_minutes}m, HR {r.heart_rate} bpm, Resp {r.respiration_rate} rpm)."
                for r in residents
            ] + [
                f"Latest Fall Event ({latest_fall.id if latest_fall else 'None'}): {latest_fall.status if latest_fall else 'No falls'}.",
                f"Recent Activity Transitions: {len(activities)} logged events across monitored rooms.",
                f"Non-Diagnostic Disclaimer: {MEDICAL_GUARDRAIL_DISCLAIMER}",
            ]
            suggested_actions = [
                {"label": "Open Live Floor Plan", "route": "/live-monitoring"},
                {"label": "View Resident Profiles", "route": "/residents"},
            ]

        reply_obj = {
            "id": f"msg-ai-{uuid.uuid4().hex[:8]}",
            "sender": "ai",
            "text": header_text,
            "timestamp": now_time,
            "bullets": bullets,
            "suggestedActions": suggested_actions,
            "citations": citations,
            "disclaimer": MEDICAL_GUARDRAIL_DISCLAIMER,
            "authorisedHouseholdId": hh_id,
            "authorisedRole": role,
            "guardrailTriggered": guardrail_triggered,
        }
        return {"reply": reply_obj, **reply_obj}
