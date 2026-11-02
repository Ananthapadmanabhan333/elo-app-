import json
from typing import Any
from backend.app.core.security import decrypt_sensitive_data
from backend.app.models.entities import (
    ActivityEvent,
    AuditLog,
    Caregiver,
    ConsentRecord,
    Device,
    EmergencyAlert,
    EmergencyContact,
    FallEvent,
    Household,
    Notification,
    Payment,
    Resident,
    Room,
    Subscription,
    User,
)


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "fullName": user.full_name,
        "phone": user.phone,
        "roleTitle": user.role_title,
        "avatar": user.avatar_url,
        "platformRole": user.platform_role,
        "emailVerified": user.email_verified,
        "twoFactorEnabled": user.two_factor_enabled,
        "biometricLogin": user.biometric_login,
        "sessionTimeoutMinutes": user.session_timeout_minutes,
    }


def serialize_household(hh: Household) -> dict[str, Any]:
    return {
        "id": hh.id,
        "name": hh.name,
        "city": hh.city,
        "country": hh.country,
        "regionCode": hh.region_code,
        "address": hh.address,
        "emergencyNumber": hh.emergency_number,
        "timezone": hh.timezone,
        "language": hh.language,
    }


def serialize_room(room: Room) -> dict[str, Any]:
    return {
        "id": room.id,
        "householdId": room.household_id,
        "name": room.name,
        "floorLevel": room.floor_level,
        "roomType": room.room_type,
    }


def serialize_contact(ec: EmergencyContact) -> dict[str, Any]:
    return {
        "id": ec.id,
        "name": ec.name,
        "relation": ec.relation,
        "phone": ec.phone,
        "priority": ec.priority,
        "notifySms": ec.notify_sms,
        "notifyCall": ec.notify_call,
    }


def serialize_activity(act: ActivityEvent) -> dict[str, Any]:
    return {
        "id": act.id,
        "householdId": act.household_id,
        "residentId": act.resident_id,
        "residentName": act.resident_name,
        "time": act.time_label,
        "activity": act.activity_type,
        "room": act.room_name,
        "severity": act.severity,
        "duration": act.duration_label,
        "notes": act.notes,
    }


def serialize_resident(res: Resident) -> dict[str, Any]:
    return {
        "id": res.id,
        "householdId": res.household_id,
        "name": res.name,
        "fullName": res.full_name,
        "age": res.age,
        "gender": res.gender,
        "avatar": res.avatar_url,
        "room": res.room_name,
        "assignedDeviceId": res.assigned_device_id,
        "assignedDeviceName": res.assigned_device_name,
        "status": res.status,
        "posture": res.posture,
        "riskLevel": res.risk_level,
        "heartRate": res.heart_rate,
        "respirationRate": res.respiration_rate,
        "sleepHours": res.sleep_hours,
        "inactivityMinutes": res.inactivity_minutes,
        "lastUpdate": res.last_update,
        "coordinates": {"x": res.coord_x, "y": res.coord_y},
        "medicalConditions": json.loads(res.medical_conditions_json or "[]"),
        "bloodGroup": res.blood_group,
        "mobilityNotes": res.mobility_notes,
        "sparkline": json.loads(res.sparkline_json or "[50,60,70]"),
        "emergencyContacts": [serialize_contact(ec) for ec in res.emergency_contacts],
        "activityHistory": [serialize_activity(a) for a in res.activity_events],
    }


def serialize_device(dev: Device) -> dict[str, Any]:
    return {
        "id": dev.id,
        "householdId": dev.household_id,
        "name": dev.name,
        "serialNumber": dev.serial_number,
        "model": dev.model,
        "room": dev.room_name,
        "assignedResidentId": dev.assigned_resident_id,
        "assignedResidentName": dev.assigned_resident_name,
        "status": dev.status,
        "signalStrength": dev.signal_strength,
        "batteryLevel": dev.battery_level,
        "hasBatteryBackup": dev.has_battery_backup,
        "firmwareVersion": dev.firmware_version,
        "latestFirmwareVersion": dev.latest_firmware_version,
        "lastSeen": dev.last_seen,
        "coordinates": {"x": dev.coord_x, "y": dev.coord_y},
        "diagnostics": json.loads(dev.diagnostics_json or "{}"),
    }


def serialize_caregiver(cg: Caregiver) -> dict[str, Any]:
    return {
        "id": cg.id,
        "householdId": cg.household_id,
        "name": cg.name,
        "email": cg.email,
        "phone": cg.phone,
        "role": cg.role,
        "avatar": cg.avatar_url,
        "status": cg.status,
        "assignedResidentIds": json.loads(cg.assigned_resident_ids_json or "[]"),
        "permissions": json.loads(cg.permissions_json or "{}"),
        "notifications": json.loads(cg.notifications_json or "{}"),
        "responseRatePercent": cg.response_rate_percent,
        "avgResponseTimeMin": cg.avg_response_time_min,
    }


def serialize_fall_event(ev: FallEvent) -> dict[str, Any]:
    return {
        "id": ev.id,
        "householdId": ev.household_id,
        "residentId": ev.resident_id,
        "residentName": ev.resident_name,
        "residentAvatar": ev.resident_avatar,
        "room": ev.room_name,
        "timestamp": ev.timestamp_label,
        "fullTimestamp": ev.full_timestamp,
        "confidence": ev.confidence,
        "severity": ev.severity,
        "status": ev.status,
        "durationSeconds": ev.duration_seconds,
        "assignedCaregiverId": ev.assigned_caregiver_id,
        "assignedCaregiverName": ev.assigned_caregiver_name,
        "notes": ev.notes,
        "falseAlarmReason": ev.false_alarm_reason,
        "aiExplanation": ev.ai_explanation,
        "impactVelocityG": ev.impact_velocity_g,
        "postFallImmobilitySeconds": ev.post_fall_immobility_seconds,
        "timeline": json.loads(ev.timeline_json or "[]"),
    }


def serialize_emergency_alert(al: EmergencyAlert) -> dict[str, Any]:
    return {
        "id": al.id,
        "householdId": al.household_id,
        "fallEventId": al.fall_event_id,
        "title": al.title,
        "subtitle": al.subtitle,
        "residentId": al.resident_id,
        "residentName": al.resident_name,
        "residentAvatar": al.resident_avatar,
        "room": al.room_name,
        "severity": al.severity,
        "status": al.status,
        "escalationStage": al.escalation_stage,
        "detectedAt": al.detected_at,
        "acknowledgedBy": al.acknowledged_by,
        "resolvedAt": al.resolved_at,
        "resolutionNotes": al.resolution_notes,
        "caregiverAlertsSent": json.loads(al.caregiver_alerts_json or "[]"),
    }


def serialize_notification(notif: Notification) -> dict[str, Any]:
    return {
        "id": notif.id,
        "householdId": notif.household_id,
        "title": notif.title,
        "description": notif.description,
        "time": notif.time_label,
        "type": notif.notif_type,
        "read": notif.read,
        "link": notif.link,
    }


def serialize_subscription(sub: Subscription) -> dict[str, Any]:
    return {
        "id": sub.id,
        "householdId": sub.household_id,
        "planId": sub.plan_id,
        "planName": sub.plan_name,
        "priceInr": sub.price_inr,
        "priceEur": sub.price_eur,
        "maxResidents": sub.max_residents,
        "maxDevices": sub.max_devices,
        "status": sub.status,
        "currencyRegion": sub.currency_region,
        "paymentMethodLabel": sub.payment_method_label,
    }


def serialize_payment(pay: Payment) -> dict[str, Any]:
    return {
        "id": pay.id,
        "date": pay.billing_date,
        "planName": pay.plan_name,
        "amountInr": pay.amount_inr,
        "amountEur": pay.amount_eur,
        "status": pay.status,
        "paymentMethod": pay.payment_method,
    }


def serialize_audit_log(log: AuditLog, include_decrypted: bool = False) -> dict[str, Any]:
    data = {
        "id": log.id,
        "householdId": log.household_id,
        "actorUserId": log.actor_user_id,
        "actorEmail": log.actor_email,
        "action": log.action,
        "resourceType": log.resource_type,
        "resourceId": log.resource_id,
        "ipAddress": log.ip_address,
        "metadata": json.loads(log.metadata_json or "{}"),
        "encryptedPayloadPresent": bool(log.encrypted_payload),
        "createdAt": log.created_at.isoformat() if log.created_at else "",
    }
    if include_decrypted and log.encrypted_payload:
        data["decryptedNote"] = decrypt_sensitive_data(log.encrypted_payload)
    return data


def serialize_consent(consent: ConsentRecord) -> dict[str, Any]:
    return {
        "id": consent.id,
        "householdId": consent.household_id,
        "userId": consent.user_id,
        "residentId": consent.resident_id,
        "regulation": consent.regulation,
        "pointCloudOnlyMode": consent.point_cloud_only_mode,
        "gdprDpdpConsent": consent.gdpr_dpdp_consent,
        "anonymizeAnalytics": consent.anonymize_analytics,
        "retentionDays": consent.retention_days,
        "grantedAt": consent.granted_at.isoformat() if consent.granted_at else "",
    }
