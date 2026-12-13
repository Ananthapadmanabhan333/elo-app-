import json
import secrets
import uuid
from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session
from backend.app.api.deps import (
    get_current_token_payload,
    get_current_user,
    record_audit_log,
    require_roles,
    verify_household_access,
)
from backend.app.api.serializers import (
    serialize_activity,
    serialize_audit_log,
    serialize_caregiver,
    serialize_consent,
    serialize_device,
    serialize_emergency_alert,
    serialize_fall_event,
    serialize_household,
    serialize_notification,
    serialize_payment,
    serialize_resident,
    serialize_room,
    serialize_subscription,
    serialize_user,
)
from backend.app.core.security import auth_adapter, hash_password, redis_store, verify_password
from backend.app.db.session import SessionLocal, get_db
from backend.app.models.entities import (
    ActivityEvent,
    AuditLog,
    Caregiver,
    ConsentRecord,
    Device,
    DeviceAssignment,
    EmergencyAlert,
    EmergencyContact,
    FallEvent,
    Household,
    HouseholdMember,
    Notification,
    Payment,
    Resident,
    Room,
    Subscription,
    User,
)
from backend.app.schemas.api_schemas import (
    AiPromptRequest,
    CaregiverInviteRequest,
    CaregiverToggleRequest,
    ConsentUpdateRequest,
    CurrencyRegionUpdateRequest,
    DeviceCreateRequest,
    DeviceProvisionRequest,
    EmergencyResolveRequest,
    FallAcknowledgeRequest,
    FallAssignCaregiverRequest,
    FallEventCreateRequest,
    FallFalseAlarmRequest,
    FallResolveRequest,
    HouseholdUpdateRequest,
    IoTTelemetryIngestRequest,
    LoginRequest,
    MobilePushTokenRegisterRequest,
    ModelVersionSwitchRequest,
    MQTTConnectivityRequest,
    OTAUpdateScheduleRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    PaymentCheckoutSessionRequest,
    PostureRoomUpdateRequest,
    RadarInferenceRequest,
    RefreshTokenRequest,
    RegisterRequest,
    ResidentCreateRequest,
    ResidentUpdateRequest,
    SimulatorTriggerRequest,
    SubscriptionChangeRequest,
    UserProfileUpdateRequest,
    VerifyEmailRequest,
)
from backend.app.services.ai_assistant_service import EPOAiAssistantService
from backend.app.services.fall_detection_ml import fall_detection_engine
from backend.app.services.iot_dynamodb import iot_dynamo_service
from backend.app.services.iot_hardware_dal import (
    HardwareCapabilityValidator,
    SimulatedIWRL6432RadarAdapter,
)
from backend.app.services.mqtt_iot_core import mqtt_iot_orchestrator
from backend.app.services.payment_gateways import payment_gateway_service
from backend.app.services.ws_manager import ws_manager

api_router = APIRouter()

PLAN_CATALOG = {
    "essential": {
        "name": "EPO Essential",
        "price_inr": 399,
        "price_eur": 9,
        "max_residents": 1,
        "max_devices": 2,
    },
    "pro": {
        "name": "EPO Home Pro",
        "price_inr": 699,
        "price_eur": 19,
        "max_residents": 4,
        "max_devices": 8,
    },
    "enterprise": {
        "name": "EPO Care Plus (Clinical / Villa)",
        "price_inr": 1499,
        "price_eur": 39,
        "max_residents": 10,
        "max_devices": 24,
    },
}


# ============================================================================
# 1. AUTHENTICATION & SESSION MANAGEMENT (Amazon Cognito + Local Adapter)
# ============================================================================
@api_router.post("/auth/register", tags=["1. Authentication"], status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered")

    user_id = f"usr-{uuid.uuid4().hex[:8]}"
    verify_token = f"vtok-{secrets.token_hex(8)}"
    new_user = User(
        id=user_id,
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        phone=payload.phone,
        role_title=payload.role.replace("_", " ").title(),
        avatar_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
        platform_role=payload.role,
        cognito_sub=f"cognito-sub-{user_id}",
        email_verified=False,
        verification_token=verify_token,
    )
    db.add(new_user)
    db.flush()

    hh_id = f"hh-{uuid.uuid4().hex[:8]}"
    is_eu = payload.region_code == "EU"
    new_hh = Household(
        id=hh_id,
        name=payload.household_name or "My EPO Household",
        city="European Union" if is_eu else "India",
        country="Germany (EU)" if is_eu else "India",
        region_code=payload.region_code,
        address="",
        emergency_number="112 (European Emergency Number)" if is_eu else "108 (India Emergency Medical Dispatch)",
        timezone="Europe/Berlin (CET, UTC+01:00)" if is_eu else "Asia/Kolkata (IST, UTC+05:30)",
        language="English (EU)" if is_eu else "English (India)",
        owner_id=user_id,
    )
    db.add(new_hh)
    db.flush()

    membership = HouseholdMember(
        id=f"hm-{uuid.uuid4().hex[:8]}",
        household_id=hh_id,
        user_id=user_id,
        role=payload.role,
    )
    db.add(membership)

    default_rooms = [
        ("Bedroom 1", "bedroom"),
        ("Bedroom 2", "bedroom"),
        ("Living Room", "living"),
        ("Kitchen", "kitchen"),
        ("Bathroom", "bathroom"),
    ]
    for r_name, r_type in default_rooms:
        db.add(
            Room(
                id=f"rm-{uuid.uuid4().hex[:8]}",
                household_id=hh_id,
                name=r_name,
                room_type=r_type,
            )
        )

    db.add(
        Subscription(
            id=f"sub-{uuid.uuid4().hex[:8]}",
            household_id=hh_id,
            plan_id="essential",
            plan_name="EPO Essential",
            price_inr=399,
            price_eur=9,
            max_residents=1,
            max_devices=2,
            status="Active",
            currency_region=payload.region_code,
        )
    )
    db.commit()

    record_audit_log(db, new_user, "USER_REGISTERED", "user", user_id, hh_id)
    tokens = auth_adapter.create_tokens(user_id, new_user.email, new_user.platform_role, hh_id)
    return {
        "user": serialize_user(new_user),
        "household_id": hh_id,
        "verification_token_dev": verify_token,
        **tokens,
    }


@api_router.post("/auth/login", tags=["1. Authentication"])
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    user = db.query(User).filter(User.email == payload.email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    first_membership = (
        db.query(HouseholdMember).filter(HouseholdMember.user_id == user.id).first()
    )
    default_hh = first_membership.household_id if first_membership else "hh-trivandrum"

    tokens = auth_adapter.create_tokens(
        user_id=user.id,
        email=user.email,
        platform_role=user.platform_role,
        default_household_id=default_hh,
        user_agent=request.headers.get("user-agent", "EPO-Client"),
    )
    record_audit_log(db, user, "USER_LOGIN", "user", user.id, default_hh)
    return {
        "user": serialize_user(user),
        "default_household_id": default_hh,
        **tokens,
    }


@api_router.post("/auth/logout", tags=["1. Authentication"])
def logout(
    token_payload: dict = Depends(get_current_token_payload),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    session_id = token_payload.get("session_id", "")
    auth_adapter.revoke_session(current_user.id, session_id)
    record_audit_log(db, current_user, "USER_LOGOUT", "session", session_id)
    return {"status": "logged_out", "revoked_session_id": session_id}


@api_router.post("/auth/verify-email", tags=["1. Authentication"])
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or user.verification_token != payload.verification_token:
        raise HTTPException(status_code=400, detail="Invalid verification token")
    user.email_verified = True
    user.verification_token = None
    db.commit()
    record_audit_log(db, user, "EMAIL_VERIFIED", "user", user.id)
    return {"status": "verified", "email": user.email}


@api_router.post("/auth/password-reset/request", tags=["1. Authentication"])
def request_password_reset(payload: PasswordResetRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        return {"status": "reset_dispatched_if_account_exists"}
    reset_tok = f"rst-{secrets.token_hex(8)}"
    user.reset_token = reset_tok
    db.commit()
    record_audit_log(db, user, "PASSWORD_RESET_REQUESTED", "user", user.id)
    return {"status": "reset_dispatched", "reset_token_dev": reset_tok}


@api_router.post("/auth/password-reset/confirm", tags=["1. Authentication"])
def confirm_password_reset(
    payload: PasswordResetConfirmRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not user.reset_token or user.reset_token != payload.reset_token:
        raise HTTPException(status_code=400, detail="Invalid password reset token")
    user.hashed_password = hash_password(payload.new_password)
    user.reset_token = None
    db.commit()
    record_audit_log(db, user, "PASSWORD_RESET_COMPLETED", "user", user.id)
    return {"status": "password_updated"}


@api_router.post("/auth/refresh", tags=["1. Authentication"])
def refresh_access_token(payload: RefreshTokenRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        claims = auth_adapter.verify_token(payload.refresh_token, expected_use="refresh")
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid refresh token: {exc}") from exc

    user = db.query(User).filter(User.id == claims["sub"], User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    first_membership = db.query(HouseholdMember).filter(HouseholdMember.user_id == user.id).first()
    default_hh = first_membership.household_id if first_membership else "hh-trivandrum"
    return auth_adapter.create_tokens(user.id, user.email, user.platform_role, default_hh)


@api_router.get("/auth/sessions", tags=["1. Authentication"])
def list_sessions(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    return {"sessions": auth_adapter.list_user_sessions(current_user.id)}


@api_router.get("/auth/me", tags=["1. Authentication"])
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    memberships = db.query(HouseholdMember).filter(HouseholdMember.user_id == current_user.id).all()
    return {
        "user": serialize_user(current_user),
        "memberships": [
            {"householdId": m.household_id, "role": m.role} for m in memberships
        ],
    }


# ============================================================================
# 2. USER MANAGEMENT & DEMO ROLE SWITCHER
# ============================================================================
@api_router.put("/users/me", tags=["2. User Management"])
def update_my_profile(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.email is not None:
        current_user.email = payload.email
    if payload.phone is not None:
        current_user.phone = payload.phone
    if payload.role_title is not None:
        current_user.role_title = payload.role_title
    if payload.two_factor_enabled is not None:
        current_user.two_factor_enabled = payload.two_factor_enabled
    if payload.biometric_login is not None:
        current_user.biometric_login = payload.biometric_login
    if payload.session_timeout_minutes is not None:
        current_user.session_timeout_minutes = payload.session_timeout_minutes
    db.commit()
    record_audit_log(db, current_user, "USER_PROFILE_UPDATED", "user", current_user.id)
    return {"user": serialize_user(current_user)}


# ============================================================================
# 3. HOUSEHOLD MANAGEMENT & FRONTEND BOOTSTRAP
# ============================================================================
@api_router.get("/bootstrap", tags=["3. Household Management"])
def get_application_bootstrap(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """
    Returns full synchronized household state for the React frontend, enforcing
    household-level tenant isolation.
    """
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")

    if current_user.platform_role == "epo_admin":
        accessible_households = db.query(Household).all()
    else:
        member_hh_ids = [
            m.household_id
            for m in db.query(HouseholdMember).filter(HouseholdMember.user_id == current_user.id).all()
        ]
        accessible_households = db.query(Household).filter(Household.id.in_(member_hh_ids)).all()

    residents = db.query(Resident).filter(Resident.household_id == household_id).all()
    devices = db.query(Device).filter(Device.household_id == household_id).all()
    caregivers = db.query(Caregiver).filter(Caregiver.household_id == household_id).all()
    fall_events = (
        db.query(FallEvent)
        .filter(FallEvent.household_id == household_id)
        .order_by(FallEvent.id.desc())
        .all()
    )
    emergency_alerts = (
        db.query(EmergencyAlert)
        .filter(EmergencyAlert.household_id == household_id)
        .order_by(EmergencyAlert.id.desc())
        .all()
    )
    notifications = (
        db.query(Notification)
        .filter(Notification.household_id == household_id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    sub = db.query(Subscription).filter(Subscription.household_id == household_id).first()
    payments = db.query(Payment).filter(Payment.household_id == household_id).all()
    consent = db.query(ConsentRecord).filter(ConsentRecord.household_id == household_id).first()
    rooms = db.query(Room).filter(Room.household_id == household_id).all()

    return {
        "user": serialize_user(current_user),
        "households": [serialize_household(h) for h in accessible_households],
        "currentHouseholdId": household_id,
        "rooms": [serialize_room(rm) for rm in rooms],
        "residents": [serialize_resident(r) for r in residents],
        "devices": [serialize_device(d) for d in devices],
        "caregivers": [serialize_caregiver(c) for c in caregivers],
        "fallEvents": [serialize_fall_event(ev) for ev in fall_events],
        "emergencyAlerts": [serialize_emergency_alert(al) for al in emergency_alerts],
        "notifications": [serialize_notification(n) for n in notifications],
        "subscription": serialize_subscription(sub) if sub else None,
        "invoices": [serialize_payment(p) for p in payments],
        "consent": serialize_consent(consent) if consent else None,
        "iotArchitecture": mqtt_iot_orchestrator.get_iot_architecture_status(household_id),
        "aiModelGovernance": fall_detection_engine.get_model_governance_summary(),
    }


@api_router.get("/households", tags=["3. Household Management"])
def list_households(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    if current_user.platform_role == "epo_admin":
        hhs = db.query(Household).all()
    else:
        hh_ids = [
            m.household_id
            for m in db.query(HouseholdMember).filter(HouseholdMember.user_id == current_user.id).all()
        ]
        hhs = db.query(Household).filter(Household.id.in_(hh_ids)).all()
    return {"items": [serialize_household(h) for h in hhs], "total": len(hhs)}


@api_router.put("/households/{household_id}", tags=["3. Household Management"])
def update_household(
    household_id: str,
    payload: HouseholdUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="primary_caregiver")
    hh = db.query(Household).filter(Household.id == household_id).first()
    if not hh:
        raise HTTPException(status_code=404, detail="Household not found")

    if payload.name is not None:
        hh.name = payload.name
    if payload.address is not None:
        hh.address = payload.address
    if payload.emergency_number is not None:
        hh.emergency_number = payload.emergency_number
    if payload.timezone is not None:
        hh.timezone = payload.timezone
    if payload.language is not None:
        hh.language = payload.language
    if payload.voice_call_escalation_delay_sec is not None:
        hh.voice_call_escalation_delay_sec = payload.voice_call_escalation_delay_sec
    if payload.inactivity_threshold_minutes is not None:
        hh.inactivity_threshold_minutes = payload.inactivity_threshold_minutes

    db.commit()
    record_audit_log(db, current_user, "HOUSEHOLD_UPDATED", "household", household_id, household_id)
    return {"household": serialize_household(hh)}


# ============================================================================
# 4. RESIDENT MANAGEMENT
# ============================================================================
@api_router.get("/residents", tags=["4. Resident Management"])
def list_residents(
    household_id: str = Query(default="hh-trivandrum"),
    search: str | None = Query(default=None),
    room: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    q = db.query(Resident).filter(Resident.household_id == household_id)
    if search:
        like_str = f"%{search}%"
        q = q.filter((Resident.name.ilike(like_str)) | (Resident.full_name.ilike(like_str)))
    if room and room != "All":
        q = q.filter(Resident.room_name == room)

    total = q.count()
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": [serialize_resident(r) for r in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@api_router.post("/residents", tags=["4. Resident Management"], status_code=status.HTTP_201_CREATED)
def create_resident(
    payload: ResidentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="primary_caregiver")
    res_id = f"res-{uuid.uuid4().hex[:8]}"
    avatar = payload.avatar or (
        "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=240&q=80"
        if payload.gender == "Female"
        else "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=240&q=80"
    )
    new_res = Resident(
        id=res_id,
        household_id=payload.household_id,
        room_name=payload.room,
        name=payload.name,
        full_name=payload.full_name,
        age=payload.age,
        gender=payload.gender,
        avatar_url=avatar,
        assigned_device_id=payload.assignedDeviceId,
        assigned_device_name=payload.assignedDeviceName,
        status="Active",
        posture=payload.posture,
        risk_level="Normal",
        heart_rate=71,
        respiration_rate=15,
        sleep_hours=7.5,
        inactivity_minutes=5,
        last_update="Just now",
        coord_x=74.0,
        coord_y=28.0,
        blood_group=payload.bloodGroup,
        mobility_notes=payload.mobilityNotes,
        medical_conditions_json=json.dumps(["Routine Geriatric Wellness Monitoring"]),
        sparkline_json=json.dumps([40, 48, 52, 49, 60, 64, 58, 70, 72, 75]),
    )
    db.add(new_res)
    db.flush()

    ec = EmergencyContact(
        id=f"ec-{uuid.uuid4().hex[:8]}",
        household_id=payload.household_id,
        resident_id=res_id,
        name=current_user.full_name,
        relation="Primary Caregiver",
        phone=current_user.phone,
        priority=1,
    )
    act = ActivityEvent(
        id=f"act-{uuid.uuid4().hex[:8]}",
        household_id=payload.household_id,
        resident_id=res_id,
        resident_name=payload.name,
        room_name=payload.room,
        activity_type=payload.posture,
        time_label="Just now",
        duration_label="1 min",
        notes="Resident profile onboarded and linked to radar sensor.",
    )
    db.add_all([ec, act])
    db.commit()
    db.refresh(new_res)

    record_audit_log(db, current_user, "RESIDENT_CREATED", "resident", res_id, payload.household_id)
    return {"resident": serialize_resident(new_res)}


@api_router.put("/residents/{resident_id}", tags=["4. Resident Management"])
def update_resident(
    resident_id: str,
    payload: ResidentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")
    verify_household_access(db, current_user, res.household_id, minimum_role="secondary_caregiver")

    if payload.name is not None:
        res.name = payload.name
    if payload.full_name is not None:
        res.full_name = payload.full_name
    if payload.age is not None:
        res.age = payload.age
    if payload.gender is not None:
        res.gender = payload.gender
    if payload.room is not None:
        res.room_name = payload.room
    if payload.assignedDeviceId is not None:
        res.assigned_device_id = payload.assignedDeviceId
    if payload.assignedDeviceName is not None:
        res.assigned_device_name = payload.assignedDeviceName
    if payload.bloodGroup is not None:
        res.blood_group = payload.bloodGroup
    if payload.mobilityNotes is not None:
        res.mobility_notes = payload.mobilityNotes
    if payload.posture is not None:
        res.posture = payload.posture

    db.commit()
    db.refresh(res)
    record_audit_log(db, current_user, "RESIDENT_UPDATED", "resident", resident_id, res.household_id)
    return {"resident": serialize_resident(res)}


# ============================================================================
# 5. CAREGIVER MANAGEMENT
# ============================================================================
@api_router.get("/caregivers", tags=["5. Caregiver Management"])
def list_caregivers(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    cgs = db.query(Caregiver).filter(Caregiver.household_id == household_id).all()
    return {"items": [serialize_caregiver(c) for c in cgs], "total": len(cgs)}


@api_router.post("/caregivers", tags=["5. Caregiver Management"], status_code=status.HTTP_201_CREATED)
def invite_caregiver(
    payload: CaregiverInviteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="primary_caregiver")
    cg_id = f"cg-{uuid.uuid4().hex[:8]}"
    new_cg = Caregiver(
        id=cg_id,
        household_id=payload.household_id,
        name=payload.name,
        email=payload.email,
        phone=payload.phone,
        role=payload.role,
        avatar_url="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80",
        status="Invited",
        assigned_resident_ids_json=json.dumps(payload.assignedResidentIds),
        permissions_json=json.dumps(
            {
                "acknowledgeEmergencies": True,
                "manageDevices": payload.role in ("Primary Caregiver", "Household Owner", "Co-Owner / Admin"),
                "editResidents": payload.role != "Family Member",
                "viewAnalytics": True,
                "manageBilling": payload.role in ("Household Owner", "Co-Owner / Admin"),
            }
        ),
        notifications_json=json.dumps(
            {"push": True, "sms": True, "whatsapp": True, "voiceCallOnHighRisk": True}
        ),
        response_rate_percent=100,
        avg_response_time_min=1.5,
    )
    db.add(new_cg)
    db.commit()
    record_audit_log(db, current_user, "CAREGIVER_INVITED", "caregiver", cg_id, payload.household_id)
    return {"caregiver": serialize_caregiver(new_cg)}


@api_router.patch("/caregivers/{caregiver_id}/permissions", tags=["5. Caregiver Management"])
def toggle_caregiver_permission(
    caregiver_id: str,
    payload: CaregiverToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cg = db.query(Caregiver).filter(Caregiver.id == caregiver_id).first()
    if not cg:
        raise HTTPException(status_code=404, detail="Caregiver not found")
    verify_household_access(db, current_user, cg.household_id, minimum_role="primary_caregiver")
    perms = json.loads(cg.permissions_json or "{}")
    perms[payload.key] = not perms.get(payload.key, False)
    cg.permissions_json = json.dumps(perms)
    db.commit()
    return {"caregiver": serialize_caregiver(cg)}


@api_router.patch("/caregivers/{caregiver_id}/notifications", tags=["5. Caregiver Management"])
def toggle_caregiver_notification(
    caregiver_id: str,
    payload: CaregiverToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cg = db.query(Caregiver).filter(Caregiver.id == caregiver_id).first()
    if not cg:
        raise HTTPException(status_code=404, detail="Caregiver not found")
    verify_household_access(db, current_user, cg.household_id, minimum_role="secondary_caregiver")
    notifs = json.loads(cg.notifications_json or "{}")
    notifs[payload.key] = not notifs.get(payload.key, False)
    cg.notifications_json = json.dumps(notifs)
    db.commit()
    return {"caregiver": serialize_caregiver(cg)}


@api_router.patch("/caregivers/{caregiver_id}/residents", tags=["5. Caregiver Management"])
def toggle_caregiver_resident(
    caregiver_id: str,
    payload: CaregiverToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cg = db.query(Caregiver).filter(Caregiver.id == caregiver_id).first()
    if not cg:
        raise HTTPException(status_code=404, detail="Caregiver not found")
    verify_household_access(db, current_user, cg.household_id, minimum_role="primary_caregiver")
    assigned = json.loads(cg.assigned_resident_ids_json or "[]")
    if payload.key in assigned:
        assigned.remove(payload.key)
    else:
        assigned.append(payload.key)
    cg.assigned_resident_ids_json = json.dumps(assigned)
    db.commit()
    return {"caregiver": serialize_caregiver(cg)}


# ============================================================================
# 6. DEVICE MANAGEMENT & DYNAMODB IOT TELEMETRY
# ============================================================================
@api_router.get("/devices", tags=["6. Device Management"])
def list_devices(
    household_id: str = Query(default="hh-trivandrum"),
    status_filter: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    q = db.query(Device).filter(Device.household_id == household_id)
    if status_filter and status_filter != "All":
        q = q.filter(Device.status == status_filter)
    devs = q.all()
    return {"items": [serialize_device(d) for d in devs], "total": len(devs)}


@api_router.post("/devices", tags=["6. Device Management"], status_code=status.HTTP_201_CREATED)
def register_device(
    payload: DeviceCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="primary_caregiver")
    if db.query(Device).filter(Device.serial_number == payload.serialNumber).first():
        raise HTTPException(status_code=400, detail="Device serial number already registered")

    res = None
    if payload.assignedResidentId:
        res = db.query(Resident).filter(Resident.id == payload.assignedResidentId).first()

    dev_id = f"dev-{uuid.uuid4().hex[:8]}"
    new_dev = Device(
        id=dev_id,
        household_id=payload.household_id,
        room_name=payload.room,
        name=payload.name,
        serial_number=payload.serialNumber,
        model=payload.model,
        assigned_resident_id=res.id if res else None,
        assigned_resident_name=res.name if res else None,
        status="Online",
        signal_strength=97,
        battery_level=100,
        has_battery_backup=True,
        firmware_version="v4.8.2",
        latest_firmware_version="v4.8.2",
        last_seen="Just now",
        coord_x=75.0,
        coord_y=26.0,
        diagnostics_json=json.dumps(
            {
                "radarFrequencyGhz": 60.5,
                "pointCloudDensity": "Optimal",
                "latencyMs": 15,
                "packetLossPercent": 0.01,
                "cpuTempCelsius": 40.5,
                "uptimePercent": 100.0,
                "lastCalibrationDate": "Oct 31, 2026",
                "mountingHeightMeters": 2.35,
                "fovDegrees": 120,
            }
        ),
    )
    db.add(new_dev)
    db.flush()

    assignment = DeviceAssignment(
        id=f"da-{uuid.uuid4().hex[:8]}",
        household_id=payload.household_id,
        device_id=dev_id,
        resident_id=res.id if res else None,
        is_primary=True,
    )
    db.add(assignment)
    db.commit()
    record_audit_log(db, current_user, "DEVICE_REGISTERED", "device", dev_id, payload.household_id)
    return {"device": serialize_device(new_dev)}


@api_router.post("/devices/{device_id}/toggle-status", tags=["6. Device Management"])
def toggle_device_status(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found")
    verify_household_access(db, current_user, dev.household_id, minimum_role="primary_caregiver")
    dev.status = "Offline" if dev.status == "Online" else "Online"
    dev.signal_strength = 96 if dev.status == "Online" else 0
    dev.last_seen = "Just now" if dev.status == "Online" else "Offline (manual test)"
    db.commit()
    return {"device": serialize_device(dev)}


@api_router.post("/devices/{device_id}/firmware-update", tags=["6. Device Management"])
def update_device_firmware(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found")
    verify_household_access(db, current_user, dev.household_id, minimum_role="primary_caregiver")
    dev.firmware_version = dev.latest_firmware_version
    dev.last_seen = "Updated just now"
    db.commit()
    record_audit_log(db, current_user, "DEVICE_FIRMWARE_UPDATED", "device", device_id, dev.household_id)
    return {"device": serialize_device(dev)}


@api_router.post("/devices/{device_id}/recalibrate", tags=["6. Device Management"])
def recalibrate_device(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found")
    verify_household_access(db, current_user, dev.household_id, minimum_role="secondary_caregiver")
    dev.signal_strength = min(100, dev.signal_strength + 2)
    diag = json.loads(dev.diagnostics_json or "{}")
    diag["pointCloudDensity"] = "Optimal"
    diag["latencyMs"] = 12
    diag["lastCalibrationDate"] = "Oct 31, 2026 (Just now)"
    dev.diagnostics_json = json.dumps(diag)
    db.commit()
    return {"device": serialize_device(dev)}


@api_router.get("/devices/{device_id}/iot-telemetry", tags=["6. Device Management"])
def get_device_iot_telemetry(
    device_id: str,
    limit: int = Query(default=15, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found")
    verify_household_access(db, current_user, dev.household_id, minimum_role="family_viewer")
    frames = iot_dynamo_service.query_device_frames(dev.household_id, device_id, limit=limit)
    return {"storageEngine": "Amazon DynamoDB (PK/SK Time-Series)", "frames": frames}


@api_router.post("/devices/iot-telemetry", tags=["6. Device Management"])
def ingest_iot_telemetry_frame(
    payload: IoTTelemetryIngestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="secondary_caregiver")
    item = iot_dynamo_service.put_telemetry_frame(
        household_id=payload.household_id,
        device_id=payload.device_id,
        room=payload.room,
        heart_rate_bpm=payload.heart_rate_bpm,
        respiration_rpm=payload.respiration_rpm,
        signal_strength=payload.signal_strength,
        z_centroid_meters=payload.z_centroid_meters,
        point_cloud_points=payload.point_cloud_points,
    )
    return {"frame": item}


# ============================================================================
# 7. LIVE MONITORING & WEBSOCKETS
# ============================================================================
@api_router.patch("/live-monitoring/residents/{resident_id}/telemetry", tags=["7. Live Monitoring"])
async def update_resident_live_telemetry(
    resident_id: str,
    payload: PostureRoomUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")
    verify_household_access(db, current_user, res.household_id, minimum_role="secondary_caregiver")

    room_coords = {
        "Bedroom 1": (26.0, 28.0),
        "Bedroom 2": (76.0, 28.0),
        "Kitchen": (24.0, 72.0),
        "Living Room": (56.0, 66.0),
        "Bathroom": (82.0, 72.0),
    }
    cx, cy = room_coords.get(payload.room, (50.0, 50.0))
    if payload.coordinates:
        cx = payload.coordinates.get("x", cx)
        cy = payload.coordinates.get("y", cy)

    res.posture = payload.posture
    res.room_name = payload.room
    res.coord_x = cx
    res.coord_y = cy
    res.last_update = "Just now"
    res.risk_level = "Low Activity" if payload.posture == "Inactivity" else "Normal"

    act = ActivityEvent(
        id=f"act-{uuid.uuid4().hex[:8]}",
        household_id=res.household_id,
        resident_id=res.id,
        resident_name=res.name,
        room_name=payload.room,
        activity_type=payload.posture,
        time_label=datetime.now().strftime("%H:%M"),
        duration_label="Live",
        notes=f"Live radar transition to {payload.posture} in {payload.room}.",
    )
    db.add(act)
    db.commit()
    db.refresh(res)

    serialized = serialize_resident(res)
    await ws_manager.broadcast_to_household(
        res.household_id,
        {
            "type": "RESIDENT_TELEMETRY_UPDATED",
            "resident": serialized,
        },
    )
    return {"resident": serialized}


@api_router.websocket("/ws/live/{household_id}")
async def websocket_live_monitoring(websocket: WebSocket, household_id: str) -> None:
    await ws_manager.connect(household_id, websocket)
    try:
        await websocket.send_json(
            {
                "type": "WS_CONNECTED",
                "householdId": household_id,
                "message": "Connected to EPO 60GHz mmWave Live Telemetry Stream",
            }
        )
        while True:
            data = await websocket.receive_json()
            if data.get("action") == "ping":
                await websocket.send_json({"type": "PONG", "timestamp": datetime.now(timezone.utc).isoformat()})
    except WebSocketDisconnect:
        ws_manager.disconnect(household_id, websocket)
    except Exception:
        ws_manager.disconnect(household_id, websocket)


# ============================================================================
# 8. ACTIVITY EVENTS
# ============================================================================
@api_router.get("/activity-events", tags=["8. Activity Events"])
def list_activity_events(
    household_id: str = Query(default="hh-trivandrum"),
    resident_id: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    q = db.query(ActivityEvent).filter(ActivityEvent.household_id == household_id)
    if resident_id:
        q = q.filter(ActivityEvent.resident_id == resident_id)
    total = q.count()
    items = q.order_by(ActivityEvent.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": [serialize_activity(a) for a in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


# ============================================================================
# 9. FALL EVENTS
# ============================================================================
@api_router.get("/fall-events", tags=["9. Fall Events"])
def list_fall_events(
    household_id: str = Query(default="hh-trivandrum"),
    search: str | None = Query(default=None),
    resident_name: str | None = Query(default=None),
    status_filter: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    q = db.query(FallEvent).filter(FallEvent.household_id == household_id)
    if search:
        like_s = f"%{search}%"
        q = q.filter(
            (FallEvent.id.ilike(like_s))
            | (FallEvent.resident_name.ilike(like_s))
            | (FallEvent.room_name.ilike(like_s))
        )
    if resident_name and resident_name != "All":
        q = q.filter(FallEvent.resident_name == resident_name)
    if status_filter and status_filter != "All":
        q = q.filter(FallEvent.status == status_filter)

    total = q.count()
    items = q.order_by(FallEvent.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": [serialize_fall_event(ev) for ev in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@api_router.post("/fall-events", tags=["9. Fall Events"], status_code=status.HTTP_201_CREATED)
async def report_fall_event(
    payload: FallEventCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="secondary_caregiver")
    res = db.query(Resident).filter(Resident.id == payload.residentId).first()
    if not res:
        res = db.query(Resident).filter(Resident.household_id == payload.household_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")

    count = db.query(FallEvent).count()
    new_id = f"FALL-{10294 + count}"
    while db.query(FallEvent).filter(FallEvent.id == new_id).first() is not None:
        new_id = f"FALL-{10294 + count}-{uuid.uuid4().hex[:4].upper()}"
    now_str = datetime.now().strftime("%H:%M:%S")
    short_time = now_str[:5]

    new_fall = FallEvent(
        id=new_id,
        household_id=payload.household_id,
        resident_id=res.id,
        resident_name=res.name,
        resident_avatar=res.avatar_url,
        room_name=payload.room,
        timestamp_label=f"Oct 31, {short_time}",
        full_timestamp=f"Oct 31, 2026, {now_str}",
        confidence=payload.confidence,
        severity=payload.severity,
        status="Active Emergency",
        duration_seconds=14,
        assigned_caregiver_id="cg-anantha",
        assigned_caregiver_name=current_user.full_name,
        notes=payload.notes,
        ai_explanation=f"60GHz mmWave radar / caregiver verified fall signature in {payload.room} for {res.name} ({payload.confidence}% confidence).",
        impact_velocity_g=2.5 if payload.severity == "High" else 1.8,
        post_fall_immobility_seconds=14,
        timeline_json=json.dumps(
            [
                {"id": f"tl-{uuid.uuid4().hex[:6]}", "time": now_str, "label": "Fall detected (AI)", "type": "detection"},
                {"id": f"tl-{uuid.uuid4().hex[:6]}", "time": now_str, "label": "Alert sent to caregivers", "type": "notification"},
            ]
        ),
    )

    emg_count = db.query(EmergencyAlert).count()
    new_emg_id = f"EMG-{9042 + emg_count}"
    while db.query(EmergencyAlert).filter(EmergencyAlert.id == new_emg_id).first() is not None:
        new_emg_id = f"EMG-{9042 + emg_count}-{uuid.uuid4().hex[:4].upper()}"
    new_alert = EmergencyAlert(
        id=new_emg_id,
        household_id=payload.household_id,
        fall_event_id=new_id,
        title=f"{payload.severity}-Risk Fall Alert — {payload.room}",
        subtitle=f"{res.name} in {payload.room} ({payload.confidence}% confidence). {payload.notes or 'Immediate verification required.'}",
        resident_id=res.id,
        resident_name=res.name,
        resident_avatar=res.avatar_url,
        room_name=payload.room,
        severity="Critical" if payload.severity == "High" else "High",
        status="Unconfirmed",
        escalation_stage=1,
        detected_at=f"Today, {now_str}",
        caregiver_alerts_json=json.dumps(
            [
                {
                    "caregiverName": current_user.full_name,
                    "channel": "Push",
                    "deliveryStatus": "Delivered",
                    "time": now_str,
                },
                {
                    "caregiverName": "Priya Menon",
                    "channel": "SMS",
                    "deliveryStatus": "Delivered",
                    "time": now_str,
                },
            ]
        ),
    )

    notif = Notification(
        id=f"notif-{uuid.uuid4().hex[:8]}",
        household_id=payload.household_id,
        user_id=current_user.id,
        title=f"New Fall Event {new_id} ({res.name})",
        description=f"{payload.severity} severity alert in {payload.room} ({payload.confidence}% confidence).",
        time_label=short_time,
        notif_type="emergency",
        read=False,
        link=f"/fall-events?eventId={new_id}",
    )

    db.add_all([new_fall, new_alert, notif])
    db.commit()

    record_audit_log(db, current_user, "FALL_EVENT_REPORTED", "fall_event", new_id, payload.household_id)
    serialized_fall = serialize_fall_event(new_fall)
    serialized_alert = serialize_emergency_alert(new_alert)

    await ws_manager.broadcast_to_household(
        payload.household_id,
        {
            "type": "FALL_EVENT_CREATED",
            "fallEvent": serialized_fall,
            "emergencyAlert": serialized_alert,
        },
    )

    return {"fallEvent": serialized_fall, "emergencyAlert": serialized_alert}


@api_router.post("/fall-events/{event_id}/acknowledge", tags=["9. Fall Events"])
async def acknowledge_fall_event(
    event_id: str,
    payload: FallAcknowledgeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ev = db.query(FallEvent).filter(FallEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Fall event not found")
    verify_household_access(db, current_user, ev.household_id, minimum_role="secondary_caregiver")

    now_str = datetime.now().strftime("%H:%M:%S")
    actor = payload.actor_name or current_user.full_name
    ev.status = "Acknowledged"
    tl = json.loads(ev.timeline_json or "[]")
    tl.append(
        {
            "id": f"tl-{uuid.uuid4().hex[:6]}",
            "time": now_str,
            "label": f"Acknowledged by {actor.split()[0]}",
            "actor": actor,
            "type": "acknowledgement",
        }
    )
    ev.timeline_json = json.dumps(tl)

    linked_alert = db.query(EmergencyAlert).filter(EmergencyAlert.fall_event_id == event_id).first()
    if linked_alert:
        linked_alert.status = "Acknowledged"
        linked_alert.acknowledged_by = f"{actor} (Just now)"

    db.commit()
    record_audit_log(db, current_user, "FALL_EVENT_ACKNOWLEDGED", "fall_event", event_id, ev.household_id)
    serialized = serialize_fall_event(ev)
    await ws_manager.broadcast_to_household(ev.household_id, {"type": "FALL_EVENT_UPDATED", "fallEvent": serialized})
    return {"fallEvent": serialized}


@api_router.post("/fall-events/{event_id}/resolve", tags=["9. Fall Events"])
async def resolve_fall_event(
    event_id: str,
    payload: FallResolveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ev = db.query(FallEvent).filter(FallEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Fall event not found")
    verify_household_access(db, current_user, ev.household_id, minimum_role="secondary_caregiver")

    now_str = datetime.now().strftime("%H:%M:%S")
    ev.status = "Resolved"
    if payload.notes:
        ev.notes = f"{ev.notes} • {payload.notes}" if ev.notes else payload.notes
    tl = json.loads(ev.timeline_json or "[]")
    tl.append(
        {
            "id": f"tl-{uuid.uuid4().hex[:6]}",
            "time": now_str,
            "label": "Marked as resolved",
            "actor": current_user.full_name,
            "type": "resolution",
        }
    )
    ev.timeline_json = json.dumps(tl)

    linked_alert = db.query(EmergencyAlert).filter(EmergencyAlert.fall_event_id == event_id).first()
    if linked_alert:
        linked_alert.status = "Resolved"
        linked_alert.resolved_at = f"Today, {now_str}"
        linked_alert.resolution_notes = payload.notes

    db.commit()
    record_audit_log(db, current_user, "FALL_EVENT_RESOLVED", "fall_event", event_id, ev.household_id)
    return {"fallEvent": serialize_fall_event(ev)}


@api_router.post("/fall-events/{event_id}/false-alarm", tags=["9. Fall Events"])
def mark_fall_false_alarm(
    event_id: str,
    payload: FallFalseAlarmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ev = db.query(FallEvent).filter(FallEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Fall event not found")
    verify_household_access(db, current_user, ev.household_id, minimum_role="secondary_caregiver")

    now_str = datetime.now().strftime("%H:%M:%S")
    ev.status = "False Alarm"
    ev.false_alarm_reason = payload.reason
    tl = json.loads(ev.timeline_json or "[]")
    tl.append(
        {
            "id": f"tl-{uuid.uuid4().hex[:6]}",
            "time": now_str,
            "label": f"Marked as False Alarm ({payload.reason})",
            "actor": current_user.full_name,
            "type": "false_alarm",
        }
    )
    ev.timeline_json = json.dumps(tl)

    linked_alert = db.query(EmergencyAlert).filter(EmergencyAlert.fall_event_id == event_id).first()
    if linked_alert:
        linked_alert.status = "Resolved"
        linked_alert.resolved_at = f"Today, {now_str}"
        linked_alert.resolution_notes = f"False Alarm: {payload.reason}"

    db.commit()
    record_audit_log(db, current_user, "FALL_EVENT_FALSE_ALARM", "fall_event", event_id, ev.household_id)
    return {"fallEvent": serialize_fall_event(ev)}


@api_router.post("/fall-events/{event_id}/assign-caregiver", tags=["9. Fall Events"])
def assign_caregiver_to_fall(
    event_id: str,
    payload: FallAssignCaregiverRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ev = db.query(FallEvent).filter(FallEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Fall event not found")
    verify_household_access(db, current_user, ev.household_id, minimum_role="secondary_caregiver")

    cg = db.query(Caregiver).filter(Caregiver.id == payload.caregiver_id).first()
    if not cg:
        raise HTTPException(status_code=404, detail="Caregiver not found")

    now_str = datetime.now().strftime("%H:%M:%S")
    ev.assigned_caregiver_id = cg.id
    ev.assigned_caregiver_name = cg.name
    tl = json.loads(ev.timeline_json or "[]")
    tl.append(
        {
            "id": f"tl-{uuid.uuid4().hex[:6]}",
            "time": now_str,
            "label": f"Assigned to {cg.name}",
            "actor": cg.name,
            "type": "notification",
        }
    )
    ev.timeline_json = json.dumps(tl)
    db.commit()
    return {"fallEvent": serialize_fall_event(ev)}


@api_router.post("/fall-events/{event_id}/request-assistance", tags=["9. Fall Events"])
def request_fall_assistance(
    event_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ev = db.query(FallEvent).filter(FallEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Fall event not found")
    verify_household_access(db, current_user, ev.household_id, minimum_role="secondary_caregiver")

    now_str = datetime.now().strftime("%H:%M:%S")
    tl = json.loads(ev.timeline_json or "[]")
    tl.append(
        {
            "id": f"tl-{uuid.uuid4().hex[:6]}",
            "time": now_str,
            "label": "Urgent caregiver & paramedic assistance requested",
            "actor": current_user.full_name,
            "type": "escalation",
        }
    )
    ev.timeline_json = json.dumps(tl)
    db.commit()
    record_audit_log(db, current_user, "EMERGENCY_ASSISTANCE_REQUESTED", "fall_event", event_id, ev.household_id)
    return {"fallEvent": serialize_fall_event(ev)}


# ============================================================================
# 10. EMERGENCY WORKFLOWS
# ============================================================================
@api_router.get("/emergency-alerts", tags=["10. Emergency Workflows"])
def list_emergency_alerts(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    alerts = (
        db.query(EmergencyAlert)
        .filter(EmergencyAlert.household_id == household_id)
        .order_by(EmergencyAlert.id.desc())
        .all()
    )
    return {"items": [serialize_emergency_alert(a) for a in alerts], "total": len(alerts)}


@api_router.post("/emergency-alerts/{alert_id}/confirm", tags=["10. Emergency Workflows"])
def confirm_emergency_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    al = db.query(EmergencyAlert).filter(EmergencyAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=404, detail="Emergency alert not found")
    verify_household_access(db, current_user, al.household_id, minimum_role="secondary_caregiver")
    al.status = "Confirmed Emergency"
    db.commit()
    record_audit_log(db, current_user, "EMERGENCY_CONFIRMED", "emergency_alert", alert_id, al.household_id)
    return {"emergencyAlert": serialize_emergency_alert(al)}


@api_router.post("/emergency-alerts/{alert_id}/acknowledge", tags=["10. Emergency Workflows"])
def acknowledge_emergency_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    al = db.query(EmergencyAlert).filter(EmergencyAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=404, detail="Emergency alert not found")
    verify_household_access(db, current_user, al.household_id, minimum_role="secondary_caregiver")
    al.status = "Acknowledged"
    al.acknowledged_by = f"{current_user.full_name} (Just now)"
    if al.fall_event_id:
        ev = db.query(FallEvent).filter(FallEvent.id == al.fall_event_id).first()
        if ev:
            ev.status = "Acknowledged"
    db.commit()
    return {"emergencyAlert": serialize_emergency_alert(al)}


@api_router.post("/emergency-alerts/{alert_id}/escalate", tags=["10. Emergency Workflows"])
def escalate_emergency_alert(
    alert_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    al = db.query(EmergencyAlert).filter(EmergencyAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=404, detail="Emergency alert not found")
    verify_household_access(db, current_user, al.household_id, minimum_role="secondary_caregiver")

    now_str = datetime.now().strftime("%H:%M:%S")
    next_stage = min(3, al.escalation_stage + 1)
    al.status = "Escalated"
    al.escalation_stage = next_stage
    dispatched = json.loads(al.caregiver_alerts_json or "[]")
    dispatched.append(
        {
            "caregiverName": (
                "Nurse Kavitha Nair, RN (Stage 2)"
                if next_stage == 2
                else "Emergency Paramedic Dispatch 108/112 (Stage 3)"
            ),
            "channel": "Voice Call",
            "deliveryStatus": "Answered",
            "time": now_str,
        }
    )
    al.caregiver_alerts_json = json.dumps(dispatched)
    db.commit()
    record_audit_log(db, current_user, f"EMERGENCY_ESCALATED_STAGE_{next_stage}", "emergency_alert", alert_id, al.household_id)
    return {"emergencyAlert": serialize_emergency_alert(al)}


@api_router.post("/emergency-alerts/{alert_id}/resolve", tags=["10. Emergency Workflows"])
def resolve_emergency_alert(
    alert_id: str,
    payload: EmergencyResolveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    al = db.query(EmergencyAlert).filter(EmergencyAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=404, detail="Emergency alert not found")
    verify_household_access(db, current_user, al.household_id, minimum_role="secondary_caregiver")

    now_str = datetime.now().strftime("%H:%M:%S")
    al.status = "Resolved"
    al.resolved_at = f"Today, {now_str}"
    al.resolution_notes = payload.resolution_notes
    if al.fall_event_id:
        ev = db.query(FallEvent).filter(FallEvent.id == al.fall_event_id).first()
        if ev:
            ev.status = "Resolved"
    db.commit()
    record_audit_log(db, current_user, "EMERGENCY_RESOLVED", "emergency_alert", alert_id, al.household_id)
    return {"emergencyAlert": serialize_emergency_alert(al)}


# ============================================================================
# 11. NOTIFICATIONS
# ============================================================================
@api_router.get("/notifications", tags=["11. Notifications"])
def list_notifications(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    notifs = (
        db.query(Notification)
        .filter(Notification.household_id == household_id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    return {"items": [serialize_notification(n) for n in notifs]}


@api_router.post("/notifications/{notif_id}/read", tags=["11. Notifications"])
def mark_notification_read(
    notif_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    notif = db.query(Notification).filter(Notification.id == notif_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    verify_household_access(db, current_user, notif.household_id, minimum_role="family_viewer")
    notif.read = True
    db.commit()
    return {"notification": serialize_notification(notif)}


@api_router.post("/notifications/read-all", tags=["11. Notifications"])
def mark_all_notifications_read(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    db.query(Notification).filter(Notification.household_id == household_id).update({"read": True})
    db.commit()
    return {"status": "all_marked_read"}


# ============================================================================
# 12. ANALYTICS
# ============================================================================
@api_router.get("/analytics/overview", tags=["12. Analytics"])
def get_analytics_overview(
    household_id: str = Query(default="hh-trivandrum"),
    period: str = Query(default="30d"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    falls = db.query(FallEvent).filter(FallEvent.household_id == household_id).all()
    devs = db.query(Device).filter(Device.household_id == household_id).all()
    residents = db.query(Resident).filter(Resident.household_id == household_id).all()

    avg_sleep = (
        round(sum(r.sleep_hours for r in residents) / len(residents), 1)
        if residents
        else 0.0
    )
    active_residents = sum(1 for r in residents if r.posture != "Inactivity")
    activity_rate = round((active_residents / len(residents)) * 100) if residents else 0
    caregivers = db.query(Caregiver).filter(Caregiver.household_id == household_id).all()
    measured_cgs = [c for c in caregivers if (c.avg_response_time_min or 0) > 0]
    avg_resp = (
        round(sum(c.avg_response_time_min for c in measured_cgs) / len(measured_cgs), 1)
        if measured_cgs
        else 0.0
    )
    online_devs = sum(1 for d in devs if d.status == "Online")
    uptime_pct = round((online_devs / len(devs)) * 100.0, 2) if devs else 0.0
    return {
        "householdId": household_id,
        "period": period,
        "totalFalls": len(falls),
        "activityRatePercent": activity_rate,
        "avgSleepHours": avg_sleep,
        "avgResponseTimeMin": avg_resp,
        "deviceUptimePercent": uptime_pct,
        "onlineDevicesCount": online_devs,
    }


# ============================================================================
# 13. AI ASSISTANT INTEGRATION INTERFACE
# ============================================================================
@api_router.post("/ai-assistant/chat", tags=["13. AI Assistant"])
@api_router.post("/ai-assistant/query", tags=["13. AI Assistant"])
def query_ai_assistant(
    payload: AiPromptRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    membership = verify_household_access(db, current_user, payload.household_id, minimum_role="family_viewer")
    hh = db.query(Household).filter(Household.id == payload.household_id).first()
    if not hh:
        raise HTTPException(status_code=404, detail="Household not found")
    role = membership.role if membership else current_user.platform_role
    return EPOAiAssistantService.answer_authorised_query(
        db=db,
        user=current_user,
        role=role,
        household=hh,
        prompt=payload.prompt,
    )


# ============================================================================
# 14. SUBSCRIPTIONS & 15. BILLING
# ============================================================================
@api_router.get("/subscriptions", tags=["14. Subscriptions"])
def get_subscription(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    sub = db.query(Subscription).filter(Subscription.household_id == household_id).first()
    invoices = db.query(Payment).filter(Payment.household_id == household_id).all()
    return {
        "subscription": serialize_subscription(sub) if sub else None,
        "invoices": [serialize_payment(p) for p in invoices],
    }


@api_router.post("/subscriptions/change-plan", tags=["14. Subscriptions"])
def change_subscription_plan(
    payload: SubscriptionChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="household_owner")
    sub = db.query(Subscription).filter(Subscription.household_id == payload.household_id).first()
    plan_meta = PLAN_CATALOG[payload.plan_id]
    if not sub:
        sub = Subscription(
            id=f"sub-{uuid.uuid4().hex[:8]}",
            household_id=payload.household_id,
        )
        db.add(sub)

    sub.plan_id = payload.plan_id
    sub.plan_name = plan_meta["name"]
    sub.price_inr = plan_meta["price_inr"]
    sub.price_eur = plan_meta["price_eur"]
    sub.max_residents = plan_meta["max_residents"]
    sub.max_devices = plan_meta["max_devices"]
    sub.status = "Active"

    new_inv = Payment(
        id=f"INV-2026-{secrets.randbelow(8999) + 1000}",
        household_id=payload.household_id,
        subscription_id=sub.id,
        billing_date="Oct 31, 2026",
        plan_name=f"{plan_meta['name']} (Plan Upgrade)",
        amount_inr=plan_meta["price_inr"],
        amount_eur=plan_meta["price_eur"],
        status="Paid",
        payment_method="UPI AutoPay / Visa •••• 4821",
    )
    db.add(new_inv)
    db.commit()
    record_audit_log(db, current_user, "SUBSCRIPTION_PLAN_CHANGED", "subscription", sub.id, payload.household_id)
    return {"subscription": serialize_subscription(sub), "newInvoice": serialize_payment(new_inv)}


@api_router.post("/subscriptions/toggle-cancel", tags=["15. Billing"])
def toggle_subscription_cancellation(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="household_owner")
    sub = db.query(Subscription).filter(Subscription.household_id == household_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")
    sub.status = "Cancelling at Period End" if sub.status == "Active" else "Active"
    db.commit()
    record_audit_log(db, current_user, "SUBSCRIPTION_STATUS_TOGGLED", "subscription", sub.id, household_id)
    return {"subscription": serialize_subscription(sub)}


@api_router.put("/billing/currency-region", tags=["15. Billing"])
def update_currency_region(
    payload: CurrencyRegionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="family_viewer")
    sub = db.query(Subscription).filter(Subscription.household_id == payload.household_id).first()
    if sub:
        sub.currency_region = payload.currency_region
        db.commit()
    return {"currencyRegion": payload.currency_region}


# ============================================================================
# 16. AUDIT LOGS & PRIVACY / CONSENT / DATA EXPORT & DELETION (GDPR & DPDP)
# ============================================================================
@api_router.get("/audit-logs", tags=["16. Audit Logs & Privacy"])
def list_audit_logs(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="primary_caregiver")
    logs = (
        db.query(AuditLog)
        .filter((AuditLog.household_id == household_id) | (AuditLog.household_id.is_(None)))
        .order_by(AuditLog.created_at.desc())
        .limit(50)
        .all()
    )
    return {"items": [serialize_audit_log(l, include_decrypted=True) for l in logs]}


@api_router.get("/privacy/consents", tags=["16. Audit Logs & Privacy"])
def get_consent_records(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    consents = db.query(ConsentRecord).filter(ConsentRecord.household_id == household_id).all()
    return {"items": [serialize_consent(c) for c in consents]}


@api_router.put("/privacy/consents", tags=["16. Audit Logs & Privacy"])
def update_consent_record(
    payload: ConsentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="household_owner")
    consent = db.query(ConsentRecord).filter(ConsentRecord.household_id == payload.household_id).first()
    if not consent:
        consent = ConsentRecord(
            id=f"consent-{uuid.uuid4().hex[:8]}",
            household_id=payload.household_id,
            user_id=current_user.id,
        )
        db.add(consent)

    if payload.point_cloud_only_mode is not None:
        consent.point_cloud_only_mode = payload.point_cloud_only_mode
    if payload.gdpr_dpdp_consent is not None:
        consent.gdpr_dpdp_consent = payload.gdpr_dpdp_consent
    if payload.anonymize_analytics is not None:
        consent.anonymize_analytics = payload.anonymize_analytics
    if payload.retention_days is not None:
        consent.retention_days = payload.retention_days

    db.commit()
    record_audit_log(db, current_user, "PRIVACY_CONSENT_UPDATED", "consent_record", consent.id, payload.household_id)
    return {"consent": serialize_consent(consent)}


@api_router.get("/privacy/data-export", tags=["16. Audit Logs & Privacy"])
def export_household_data_bundle(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """GDPR Article 20 & India DPDP Act Data Portability Export."""
    verify_household_access(db, current_user, household_id, minimum_role="primary_caregiver")
    hh = db.query(Household).filter(Household.id == household_id).first()
    residents = db.query(Resident).filter(Resident.household_id == household_id).all()
    devices = db.query(Device).filter(Device.household_id == household_id).all()
    falls = db.query(FallEvent).filter(FallEvent.household_id == household_id).all()
    consents = db.query(ConsentRecord).filter(ConsentRecord.household_id == household_id).all()

    record_audit_log(db, current_user, "GDPR_DPDP_DATA_EXPORTED", "household", household_id, household_id)
    return {
        "exportFormat": "EPO-GDPR-DPDP-JSON-v2.0",
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "household": serialize_household(hh) if hh else None,
        "residents": [serialize_resident(r) for r in residents],
        "devices": [serialize_device(d) for d in devices],
        "fallEvents": [serialize_fall_event(f) for f in falls],
        "consentRecords": [serialize_consent(c) for c in consents],
    }


@api_router.delete("/privacy/data-deletion/{resident_id}", tags=["16. Audit Logs & Privacy"])
def delete_resident_personal_data(
    resident_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """GDPR Article 17 Right to Erasure & India DPDP Act Data Deletion."""
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")
    verify_household_access(db, current_user, res.household_id, minimum_role="household_owner")

    hh_id = res.household_id
    res_name = res.name
    db.query(FallEvent).filter(FallEvent.resident_id == resident_id).delete()
    db.query(ActivityEvent).filter(ActivityEvent.resident_id == resident_id).delete()
    db.query(EmergencyContact).filter(EmergencyContact.resident_id == resident_id).delete()
    db.delete(res)
    db.commit()

    record_audit_log(
        db,
        current_user,
        "GDPR_DPDP_RESIDENT_ERASED",
        "resident",
        resident_id,
        hh_id,
        sensitive_note=f"Right-to-erasure executed for resident {res_name}",
    )
    return {"status": "erased", "deletedResidentId": resident_id}


# ============================================================================
# 17. PLATFORM ADMINISTRATION (EPO Admin Role Only)
# ============================================================================
@api_router.get("/admin/platform-summary", tags=["17. Platform Administration"])
def get_platform_admin_summary(
    current_user: User = Depends(require_roles("epo_admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {
        "totalUsers": db.query(User).count(),
        "totalHouseholds": db.query(Household).count(),
        "totalResidents": db.query(Resident).count(),
        "totalDevices": db.query(Device).count(),
        "totalFallEvents": db.query(FallEvent).count(),
        "totalAuditLogs": db.query(AuditLog).count(),
        "redisBackend": redis_store.backend_type,
        "authProvider": "Amazon Cognito + Local Dev Adapter",
        "iotStorage": "Amazon DynamoDB High-Velocity Partition Engine",
    }


# ============================================================================
# 18. AI & IoT ENGINEERING (TI IWRL6432 + ESP32-S3, MQTT, SIMULATOR, PYTORCH ML)
# ============================================================================
async def _persist_and_broadcast_sensor_event(
    db: Session,
    current_user: User,
    mqtt_result: dict[str, Any],
) -> dict[str, Any]:
    """
    Persists an ingested MQTT sensor event + PyTorch AI inference result to
    PostgreSQL/SQLite + DynamoDB and broadcasts live updates via WebSocket.
    Always preserves `is_simulated` provenance so simulated events are never presented as real sensor data.
    """
    payload = mqtt_result["payload"]
    inference = mqtt_result["inference"]
    household_id = str(payload.get("household_id", "hh-trivandrum"))
    device_id = str(payload.get("device_id", "dev-1"))
    resident_id = payload.get("resident_id") or "res-1"
    room_name = str(payload.get("room_name", "Bedroom 1"))
    scenario_type = str(payload.get("scenario_type", "walking"))
    is_simulated = bool(payload.get("is_simulated", True))
    replayed = bool(payload.get("replayed_from_offline_buffer", False))

    sim_badge = "[SIMULATED TI IWRL6432] " if is_simulated else "[TI IWRL6432 HARDWARE] "
    replay_badge = "[REPLAYED FROM ESP32-S3 OFFLINE BUFFER] " if replayed else ""

    # 1. Persist high-frequency telemetry frame in DynamoDB
    iot_dynamo_service.put_telemetry_frame(
        household_id=household_id,
        device_id=device_id,
        room=room_name,
        heart_rate_bpm=max(30, min(220, int(payload.get("heart_rate_bpm", 74)))),
        respiration_rpm=max(5, min(60, int(payload.get("respiration_rpm", 16)))),
        signal_strength=max(0, min(100, int(payload.get("signal_strength_pct", 94)))),
        z_centroid_meters=float(payload.get("centroid_z_m", 1.25)),
        point_cloud_points=int(payload.get("point_cloud_density", 130)),
    )

    # 2. Update Device status & telemetry in relational DB
    dev = db.query(Device).filter(Device.id == device_id).first()
    if dev:
        if scenario_type == "device_offline":
            dev.status = "Offline"
            dev.signal_strength = 0
            dev.last_seen = f"{sim_badge}Offline alert"
        elif scenario_type == "battery_alert":
            dev.status = "Online"
            dev.battery_level = int(payload.get("battery_level", 14))
            dev.signal_strength = int(payload.get("signal_strength_pct", 92))
            dev.last_seen = f"{sim_badge}Low battery ({dev.battery_level}%)"
        else:
            dev.status = "Online"
            dev.battery_level = int(payload.get("battery_level", dev.battery_level or 96))
            dev.signal_strength = int(payload.get("signal_strength_pct", 94))
            dev.last_seen = f"{sim_badge}Just now"

    # 3. Update Resident posture & vitals
    res = db.query(Resident).filter(Resident.id == resident_id, Resident.household_id == household_id).first()
    if not res:
        res = db.query(Resident).filter(Resident.household_id == household_id).first()

    created_fall_obj = None
    created_alert_obj = None
    created_notif_obj = None
    created_activity_obj = None

    now_str = datetime.now().strftime("%H:%M:%S")
    short_time = now_str[:5]

    if res and scenario_type != "device_offline":
        room_coords = {
            "Bedroom 1": (26.0, 28.0),
            "Master Bedroom": (26.0, 28.0),
            "Bedroom 2": (76.0, 28.0),
            "Kitchen": (24.0, 72.0),
            "Living Room": (56.0, 66.0),
            "Bathroom": (82.0, 72.0),
            "En-Suite Bathroom": (82.0, 72.0),
        }
        cx, cy = room_coords.get(room_name, (res.coord_x, res.coord_y))
        res.posture = str(inference.get("activity_label", "Walking"))
        res.room_name = room_name
        res.coord_x = cx
        res.coord_y = cy
        res.heart_rate = int(payload.get("heart_rate_bpm", res.heart_rate))
        res.respiration_rate = int(payload.get("respiration_rpm", res.respiration_rate))
        res.inactivity_minutes = int(float(payload.get("inactivity_duration_sec", 0.0)) // 60)
        res.last_update = f"{sim_badge}Just now"
        if inference.get("fall_detected"):
            res.risk_level = "High Fall Risk"
        elif inference.get("inactivity_alert"):
            res.risk_level = "Low Activity"
        else:
            res.risk_level = "Normal"

        created_activity_obj = ActivityEvent(
            id=f"act-{uuid.uuid4().hex[:8]}",
            household_id=household_id,
            resident_id=res.id,
            resident_name=res.name,
            room_name=room_name,
            activity_type=res.posture,
            severity=str(inference.get("severity", "Normal")),
            time_label=short_time,
            duration_label="Simulated Live" if is_simulated else "Live",
            notes=f"{sim_badge}{replay_badge}{inference.get('explanation', '')}",
        )
        db.add(created_activity_obj)

        # 4. If PyTorch Fall Detection Engine detected a fall, create FallEvent + EmergencyAlert + Notification
        if inference.get("fall_detected"):
            fall_count = db.query(FallEvent).count()
            new_fall_id = f"FALL-{10300 + fall_count}"
            while db.query(FallEvent).filter(FallEvent.id == new_fall_id).first() is not None:
                new_fall_id = f"FALL-{10300 + fall_count}-{uuid.uuid4().hex[:4].upper()}"
            conf_pct = int(inference.get("confidence_pct", 94))
            sev = str(inference.get("severity", "High"))
            vel_z = abs(float(payload.get("vertical_velocity_mps", -2.35)))
            immob_sec = int(float(payload.get("inactivity_duration_sec", 20)))

            created_fall_obj = FallEvent(
                id=new_fall_id,
                household_id=household_id,
                resident_id=res.id,
                resident_name=res.name,
                resident_avatar=res.avatar_url,
                room_name=room_name,
                timestamp_label=f"Oct 31, {short_time}",
                full_timestamp=f"Oct 31, 2026, {now_str}",
                confidence=conf_pct,
                severity=sev,
                status="Active Emergency",
                duration_seconds=max(5, immob_sec),
                assigned_caregiver_id="cg-anantha",
                assigned_caregiver_name=current_user.full_name,
                notes=f"{sim_badge}{replay_badge}Generated by {payload.get('data_source', 'SIMULATED_TI_IWRL6432')} (Event {payload.get('event_id')}).",
                ai_explanation=str(inference.get("explanation")),
                impact_velocity_g=round(max(1.2, vel_z * 1.08), 2),
                post_fall_immobility_seconds=max(5, immob_sec),
                timeline_json=json.dumps(
                    [
                        {
                            "id": f"tl-{uuid.uuid4().hex[:6]}",
                            "time": now_str,
                            "label": f"{sim_badge}Fall detected by PyTorch {inference.get('model_version')}",
                            "type": "detection",
                        },
                        {
                            "id": f"tl-{uuid.uuid4().hex[:6]}",
                            "time": now_str,
                            "label": "MQTT QoS 1 alert ingested & dispatched to caregivers",
                            "type": "notification",
                        },
                    ]
                ),
            )
            emg_count = db.query(EmergencyAlert).count()
            new_emg_id = f"EMG-{9050 + emg_count}"
            while db.query(EmergencyAlert).filter(EmergencyAlert.id == new_emg_id).first() is not None:
                new_emg_id = f"EMG-{9050 + emg_count}-{uuid.uuid4().hex[:4].upper()}"
            created_alert_obj = EmergencyAlert(
                id=new_emg_id,
                household_id=household_id,
                fall_event_id=new_fall_id,
                title=f"{sim_badge}{sev}-Risk Fall Alert — {room_name}",
                subtitle=f"{res.name} in {room_name} ({conf_pct}% AI confidence). {replay_badge}Verify immediately.",
                resident_id=res.id,
                resident_name=res.name,
                resident_avatar=res.avatar_url,
                room_name=room_name,
                severity="Critical" if sev == "High" else "High",
                status="Unconfirmed",
                escalation_stage=1,
                detected_at=f"Today, {now_str}",
                caregiver_alerts_json=json.dumps(
                    [
                        {
                            "caregiverName": current_user.full_name,
                            "channel": "Push",
                            "deliveryStatus": "Delivered",
                            "time": now_str,
                        }
                    ]
                ),
            )
            created_notif_obj = Notification(
                id=f"notif-{uuid.uuid4().hex[:8]}",
                household_id=household_id,
                user_id=current_user.id,
                title=f"{sim_badge}Fall Detected {new_fall_id} ({res.name})",
                description=f"{sev} severity fall in {room_name} ({conf_pct}% confidence, model {inference.get('model_version')}).",
                time_label=short_time,
                notif_type="emergency",
                read=False,
                link=f"/fall-events?eventId={new_fall_id}",
            )
            db.add_all([created_fall_obj, created_alert_obj, created_notif_obj])

    # 5. Device offline / battery / prolonged inactivity notifications
    if scenario_type in ("device_offline", "battery_alert") or inference.get("inactivity_alert"):
        if not created_notif_obj:
            if scenario_type == "device_offline":
                n_title = f"{sim_badge}Sensor Offline: {dev.name if dev else device_id}"
                n_desc = f"MQTT keep-alive lost for {device_id} in {room_name}. ESP32-S3 local edge monitoring active."
                n_type = "device"
                n_link = "/devices"
            elif scenario_type == "battery_alert":
                n_title = f"{sim_badge}Low Battery Backup ({payload.get('battery_level', 14)}%)"
                n_desc = f"UPS backup battery on {dev.name if dev else device_id} ({room_name}) dropped to {payload.get('battery_level', 14)}%."
                n_type = "device"
                n_link = "/devices"
            else:
                n_title = f"{sim_badge}Prolonged Inactivity Alert ({res.name if res else 'Resident'})"
                n_desc = str(inference.get("inactivity_reason") or f"Stationary threshold exceeded in {room_name}.")
                n_type = "warning"
                n_link = "/live-monitoring"

            created_notif_obj = Notification(
                id=f"notif-{uuid.uuid4().hex[:8]}",
                household_id=household_id,
                user_id=current_user.id,
                title=n_title,
                description=n_desc,
                time_label=short_time,
                notif_type=n_type,
                read=False,
                link=n_link,
            )
            db.add(created_notif_obj)

    db.commit()

    ws_event: dict[str, Any] = {
        "type": "IOT_SENSOR_EVENT_INGESTED",
        "isSimulated": is_simulated,
        "dataSource": payload.get("data_source", "SIMULATED_TI_IWRL6432"),
        "scenarioType": scenario_type,
        "replayedFromOfflineBuffer": replayed,
        "inference": inference,
        "resident": serialize_resident(res) if res else None,
        "device": serialize_device(dev) if dev else None,
        "fallEvent": serialize_fall_event(created_fall_obj) if created_fall_obj else None,
        "emergencyAlert": serialize_emergency_alert(created_alert_obj) if created_alert_obj else None,
        "notification": serialize_notification(created_notif_obj) if created_notif_obj else None,
        "activityEvent": serialize_activity(created_activity_obj) if created_activity_obj else None,
    }
    await ws_manager.broadcast_to_household(household_id, ws_event)
    return ws_event


@api_router.get("/iot/architecture", tags=["18. AI & IoT Engineering"])
def get_iot_architecture_overview(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    return mqtt_iot_orchestrator.get_iot_architecture_status(household_id)


@api_router.post("/iot/provision", tags=["18. AI & IoT Engineering"], status_code=status.HTTP_201_CREATED)
def provision_iot_device(
    payload: DeviceProvisionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="primary_caregiver")
    identity = mqtt_iot_orchestrator.provision_device_identity(
        device_id=payload.device_id,
        serial_number=payload.serial_number,
        household_id=payload.household_id,
        uart_baud_rate=payload.uart_baud_rate,
        frame_rate_hz=payload.frame_rate_hz,
    )
    record_audit_log(
        db,
        current_user,
        "IOT_DEVICE_PROVISIONED_AWS_IOT_CORE",
        "device",
        payload.device_id,
        payload.household_id,
    )
    return {"identity": identity.__dict__}


@api_router.post("/iot/simulator/trigger", tags=["18. AI & IoT Engineering"])
async def trigger_radar_device_simulator(
    payload: SimulatorTriggerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """
    Triggers a clearly labelled simulated event from the TI IWRL6432 + ESP32-S3 simulator
    (`walking`, `sitting`, `standing`, `lying`, `inactivity`, `possible_fall`, `device_offline`, `battery_alert`)
    and routes it through MQTT -> AI Fall Detection Engine -> Database -> WebSocket -> Dashboard.
    """
    verify_household_access(db, current_user, payload.household_id, minimum_role="secondary_caregiver")
    dev = db.query(Device).filter(Device.id == payload.device_id).first()
    fw_ver = dev.firmware_version if dev else "v4.8.2"

    adapter = SimulatedIWRL6432RadarAdapter(
        device_id=payload.device_id,
        household_id=payload.household_id,
        room_name=payload.room_name,
        firmware_version=fw_ver,
    )
    sim_event = adapter.read_sensor_event(
        scenario=payload.scenario_type,
        resident_id=payload.resident_id,
    )
    mqtt_result = mqtt_iot_orchestrator.publish_sensor_event(sim_event)

    persisted_ws_event = None
    if mqtt_result.get("status") == "INGESTED":
        persisted_ws_event = await _persist_and_broadcast_sensor_event(db, current_user, mqtt_result)

    return {
        "simulatorDisclaimer": "SIMULATED SENSOR TELEMETRY — Generated by SimulatedIWRL6432RadarAdapter. Never treated as clinical or physical hardware data.",
        "mqttResult": mqtt_result,
        "persistedEvent": persisted_ws_event,
        "iotArchitecture": mqtt_iot_orchestrator.get_iot_architecture_status(payload.household_id),
    }


@api_router.post("/iot/mqtt/ingest", tags=["18. AI & IoT Engineering"])
async def ingest_mqtt_sensor_event(
    payload: dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """
    Ingests an arbitrary MQTT sensor payload (simulated or hardware adapter),
    enforcing HMAC verification, timestamp validation, event deduplication, and AI inference.
    """
    hh_id = str(payload.get("household_id", "hh-trivandrum"))
    verify_household_access(db, current_user, hh_id, minimum_role="secondary_caregiver")
    mqtt_result = mqtt_iot_orchestrator.publish_sensor_event(payload)
    persisted_ws_event = None
    if mqtt_result.get("status") == "INGESTED":
        persisted_ws_event = await _persist_and_broadcast_sensor_event(db, current_user, mqtt_result)
    return {
        "mqttResult": mqtt_result,
        "persistedEvent": persisted_ws_event,
    }


@api_router.post("/iot/connectivity", tags=["18. AI & IoT Engineering"])
async def set_mqtt_cloud_connectivity(
    payload: MQTTConnectivityRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """
    Toggles cloud MQTT connectivity for the ESP32-S3 gateway.
    - When `cloud_connected=False`: events are buffered on the gateway and fall detection runs locally on the edge.
    - When `cloud_connected=True`: automatically replays all buffered events in chronological order.
    """
    verify_household_access(db, current_user, payload.household_id, minimum_role="secondary_caregiver")
    state = mqtt_iot_orchestrator.set_cloud_connectivity(payload.cloud_connected)

    replayed_events: list[dict[str, Any]] = []
    if payload.cloud_connected and mqtt_iot_orchestrator.offline_edge_buffer:
        pending = list(mqtt_iot_orchestrator.offline_edge_buffer)
        mqtt_iot_orchestrator.offline_edge_buffer.clear()
        for buffered_item in pending:
            raw_evt = dict(buffered_item["payload"])
            raw_evt["replayed_from_offline_buffer"] = True
            raw_evt["offline_buffered"] = True
            res_ing = mqtt_iot_orchestrator.publish_sensor_event(raw_evt)
            if res_ing.get("status") == "INGESTED":
                persisted = await _persist_and_broadcast_sensor_event(db, current_user, res_ing)
                replayed_events.append(persisted)

    return {
        "connectivity": state,
        "replayedEventsCount": len(replayed_events),
        "replayedEvents": replayed_events,
        "iotArchitecture": mqtt_iot_orchestrator.get_iot_architecture_status(payload.household_id),
    }


@api_router.post("/iot/ota/update", tags=["18. AI & IoT Engineering"])
def trigger_ota_firmware_update(
    payload: OTAUpdateScheduleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="primary_caregiver")
    dev = db.query(Device).filter(Device.id == payload.device_id, Device.household_id == payload.household_id).first()
    if not dev:
        dev = db.query(Device).filter(Device.household_id == payload.household_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found")

    try:
        job = mqtt_iot_orchestrator.schedule_ota_update(
            device_id=dev.id,
            household_id=payload.household_id,
            current_version=dev.firmware_version,
            target_version=payload.target_version,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    dev.firmware_version = payload.target_version
    dev.latest_firmware_version = payload.target_version
    dev.last_seen = f"OTA Updated to {payload.target_version}"
    db.commit()

    record_audit_log(
        db,
        current_user,
        f"IOT_OTA_UPDATED_{payload.target_version}",
        "device",
        dev.id,
        payload.household_id,
    )
    return {
        "otaJob": job.__dict__,
        "device": serialize_device(dev),
        "iotArchitecture": mqtt_iot_orchestrator.get_iot_architecture_status(payload.household_id),
    }


@api_router.get("/ai/models", tags=["18. AI & IoT Engineering"])
def get_ai_model_governance(
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    return fall_detection_engine.get_model_governance_summary()


@api_router.post("/ai/models/active", tags=["18. AI & IoT Engineering"])
def switch_active_ai_model(
    payload: ModelVersionSwitchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="primary_caregiver")
    try:
        active_meta = fall_detection_engine.set_active_model_version(payload.model_version)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    record_audit_log(
        db,
        current_user,
        f"AI_MODEL_VERSION_SWITCHED_{payload.model_version}",
        "ai_model",
        payload.model_version,
        payload.household_id,
    )
    return {
        "activeModel": active_meta,
        "aiModelGovernance": fall_detection_engine.get_model_governance_summary(),
    }


@api_router.post("/ai/infer", tags=["18. AI & IoT Engineering"])
def run_direct_radar_inference(
    payload: RadarInferenceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="family_viewer")
    result = fall_detection_engine.predict_event(payload.model_dump())
    return {"inference": result.to_dict()}


# ============================================================================
# 19. PHASE 4 PAYMENTS (RAZORPAY INDIA & STRIPE EU WEBHOOKS) & MOBILE API
# ============================================================================
@api_router.post("/payments/checkout/session", tags=["19. Phase 4 Payments & Mobile"])
def create_payment_checkout_session(
    payload: PaymentCheckoutSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="household_owner")
    session_obj = payment_gateway_service.create_checkout_session(
        household_id=payload.household_id,
        plan_id=payload.plan_id,
        region=payload.region,
    )
    record_audit_log(
        db,
        current_user,
        f"PAYMENT_CHECKOUT_CREATED_{session_obj.provider.upper()}",
        "subscription",
        session_obj.checkout_session_id,
        payload.household_id,
    )
    return {"checkoutSession": session_obj.to_dict()}


def _apply_webhook_subscription_lifecycle(
    db: Session,
    household_id: str,
    plan_id: str,
    event_type: str,
    provider: str,
    event_id: str,
) -> dict[str, Any]:
    sub = db.query(Subscription).filter(Subscription.household_id == household_id).first()
    plan_meta = PLAN_CATALOG.get(plan_id, PLAN_CATALOG["pro"])
    if not sub:
        sub = Subscription(
            id=f"sub-{uuid.uuid4().hex[:8]}",
            household_id=household_id,
        )
        db.add(sub)
        db.flush()

    invoice_created = None
    if event_type in (
        "payment.captured",
        "subscription.activated",
        "checkout.session.completed",
        "invoice.paid",
    ):
        sub.plan_id = plan_id
        sub.plan_name = plan_meta["name"]
        sub.price_inr = plan_meta["price_inr"]
        sub.price_eur = plan_meta["price_eur"]
        sub.max_residents = plan_meta["max_residents"]
        sub.max_devices = plan_meta["max_devices"]
        sub.status = "Active"
        sub.currency_region = "IN" if provider == "razorpay" else "EU"

        invoice_created = Payment(
            id=f"INV-2026-{secrets.randbelow(8999) + 1000}",
            household_id=household_id,
            subscription_id=sub.id,
            billing_date=datetime.now().strftime("%b %d, %Y"),
            plan_name=f"{plan_meta['name']} ({provider.title()} Sandbox Verified)",
            amount_inr=plan_meta["price_inr"],
            amount_eur=plan_meta["price_eur"],
            status="Paid",
            payment_method="Razorpay UPI/Card (Sandbox)" if provider == "razorpay" else "Stripe SEPA/Card (Sandbox)",
        )
        db.add(invoice_created)
    elif event_type in ("payment.failed", "invoice.payment_failed"):
        sub.status = "Past Due (Grace Period)"
    elif event_type in ("subscription.cancelled", "customer.subscription.deleted"):
        sub.status = "Cancelling at Period End"

    db.commit()
    return {
        "webhookEventId": event_id,
        "provider": provider,
        "eventType": event_type,
        "subscription": serialize_subscription(sub),
        "invoice": serialize_payment(invoice_created) if invoice_created else None,
    }


@api_router.post("/payments/webhooks/razorpay", tags=["19. Phase 4 Payments & Mobile"])
async def handle_razorpay_webhook(
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw_body = await request.body()
    sig_header = request.headers.get("X-Razorpay-Signature", "")
    if not payment_gateway_service.verify_razorpay_webhook(raw_body, sig_header):
        raise HTTPException(status_code=400, detail="Invalid X-Razorpay-Signature HMAC-SHA256")

    body = json.loads(raw_body.decode("utf-8"))
    event_id = str(body.get("event_id") or body.get("id") or f"rzp-evt-{uuid.uuid4().hex[:8]}")
    if event_id in payment_gateway_service.webhook_events_processed:
        return {"status": "duplicate_ignored", "webhookEventId": event_id}

    payment_gateway_service.webhook_events_processed.add(event_id)
    event_type = str(body.get("event", "payment.captured"))
    notes = body.get("payload", {}).get("payment", {}).get("entity", {}).get("notes", {})
    household_id = str(notes.get("household_id") or body.get("household_id") or "hh-trivandrum")
    plan_id = str(notes.get("plan_id") or body.get("plan_id") or "pro")

    result = _apply_webhook_subscription_lifecycle(
        db=db,
        household_id=household_id,
        plan_id=plan_id,
        event_type=event_type,
        provider="razorpay",
        event_id=event_id,
    )
    return {"status": "verified_and_processed", **result}


@api_router.post("/payments/webhooks/stripe", tags=["19. Phase 4 Payments & Mobile"])
async def handle_stripe_webhook(
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw_body = await request.body()
    sig_header = request.headers.get("Stripe-Signature", "")
    if not payment_gateway_service.verify_stripe_webhook(raw_body, sig_header):
        raise HTTPException(status_code=400, detail="Invalid Stripe-Signature HMAC-SHA256 or expired timestamp")

    body = json.loads(raw_body.decode("utf-8"))
    event_id = str(body.get("id") or f"evt_stripe_{uuid.uuid4().hex[:8]}")
    if event_id in payment_gateway_service.webhook_events_processed:
        return {"status": "duplicate_ignored", "webhookEventId": event_id}

    payment_gateway_service.webhook_events_processed.add(event_id)
    event_type = str(body.get("type", "checkout.session.completed"))
    metadata = body.get("data", {}).get("object", {}).get("metadata", {})
    household_id = str(metadata.get("household_id") or body.get("household_id") or "hh-trivandrum")
    plan_id = str(metadata.get("plan_id") or body.get("plan_id") or "pro")

    result = _apply_webhook_subscription_lifecycle(
        db=db,
        household_id=household_id,
        plan_id=plan_id,
        event_type=event_type,
        provider="stripe",
        event_id=event_id,
    )
    return {"status": "verified_and_processed", **result}


@api_router.post("/mobile/push/register", tags=["19. Phase 4 Payments & Mobile"])
def register_mobile_push_token(
    payload: MobilePushTokenRegisterRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, payload.household_id, minimum_role="family_viewer")
    record_audit_log(
        db,
        current_user,
        f"MOBILE_PUSH_REGISTERED_{payload.platform.upper()}",
        "mobile_device",
        payload.expo_push_token,
        payload.household_id,
    )
    return {
        "status": "registered",
        "expoPushToken": payload.expo_push_token,
        "platform": payload.platform,
        "snsEndpointArn": f"arn:aws:sns:eu-central-1:491082349120:endpoint/APNS_OR_GCM/EPO-Mobile/{uuid.uuid4().hex[:12]}",
        "deepLinkScheme": "epo-caregiver://",
    }


@api_router.get("/mobile/deep-link/resolve", tags=["19. Phase 4 Payments & Mobile"])
def resolve_mobile_emergency_deep_link(
    uri: str = Query(..., description="e.g. epo-caregiver://emergency/EMG-9041 or epo-caregiver://fall/FALL-10293"),
    household_id: str = Query(default="hh-trivandrum"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    verify_household_access(db, current_user, household_id, minimum_role="family_viewer")
    clean = uri.replace("epo-caregiver://", "").strip("/")
    parts = clean.split("/")
    target_type = parts[0] if parts else "emergency"
    target_id = parts[1] if len(parts) > 1 else "EMG-9041"

    if target_type == "fall":
        fall = db.query(FallEvent).filter(FallEvent.id == target_id, FallEvent.household_id == household_id).first()
        if not fall:
            fall = db.query(FallEvent).filter(FallEvent.household_id == household_id).first()
        return {
            "resolvedScreen": "10_FallAlerts",
            "targetId": target_id,
            "fallEvent": serialize_fall_event(fall) if fall else None,
        }
    else:
        alert = db.query(EmergencyAlert).filter(EmergencyAlert.id == target_id, EmergencyAlert.household_id == household_id).first()
        if not alert:
            alert = db.query(EmergencyAlert).filter(EmergencyAlert.household_id == household_id).first()
        return {
            "resolvedScreen": "11_EmergencyResponse",
            "targetId": target_id,
            "emergencyAlert": serialize_emergency_alert(alert) if alert else None,
        }


