from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    phone = Column(String(64), nullable=False)
    role_title = Column(String(128), nullable=False, default="Household Owner")
    avatar_url = Column(String(512), nullable=False)
    platform_role = Column(
        String(64),
        nullable=False,
        default="household_owner",
    )  # household_owner | primary_caregiver | secondary_caregiver | family_viewer | epo_admin
    cognito_sub = Column(String(128), unique=True, nullable=True)
    email_verified = Column(Boolean, default=True, nullable=False)
    verification_token = Column(String(128), nullable=True)
    reset_token = Column(String(128), nullable=True)
    two_factor_enabled = Column(Boolean, default=True, nullable=False)
    biometric_login = Column(Boolean, default=True, nullable=False)
    session_timeout_minutes = Column(Integer, default=30, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    household_memberships = relationship(
        "HouseholdMember", back_populates="user", cascade="all, delete-orphan"
    )


class Household(Base):
    __tablename__ = "households"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    city = Column(String(128), nullable=False)
    country = Column(String(128), nullable=False)
    region_code = Column(String(16), nullable=False, default="IN")  # IN | EU
    address = Column(Text, nullable=False)
    emergency_number = Column(String(128), nullable=False)
    timezone = Column(String(128), nullable=False)
    language = Column(String(64), nullable=False, default="English (India)")
    voice_call_escalation_delay_sec = Column(Integer, default=45, nullable=False)
    inactivity_threshold_minutes = Column(Integer, default=40, nullable=False)
    quiet_hours_enabled = Column(Boolean, default=False, nullable=False)
    owner_id = Column(String(64), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    members = relationship("HouseholdMember", back_populates="household", cascade="all, delete-orphan")
    rooms = relationship("Room", back_populates="household", cascade="all, delete-orphan")
    residents = relationship("Resident", back_populates="household", cascade="all, delete-orphan")
    caregivers = relationship("Caregiver", back_populates="household", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="household", cascade="all, delete-orphan")


class HouseholdMember(Base):
    __tablename__ = "household_members"
    __table_args__ = (
        UniqueConstraint("household_id", "user_id", name="uq_household_member_user"),
        Index("ix_household_members_hh_role", "household_id", "role"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(
        String(64),
        nullable=False,
        default="household_owner",
    )  # household_owner | primary_caregiver | secondary_caregiver | family_viewer | epo_admin
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    household = relationship("Household", back_populates="members")
    user = relationship("User", back_populates="household_memberships")


class Room(Base):
    __tablename__ = "rooms"
    __table_args__ = (
        UniqueConstraint("household_id", "name", name="uq_room_household_name"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(128), nullable=False)  # Bedroom 1, Bedroom 2, Kitchen, Living Room, Bathroom
    floor_level = Column(Integer, default=1, nullable=False)
    room_type = Column(String(64), default="bedroom", nullable=False)
    bounds_json = Column(Text, default="{}", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    household = relationship("Household", back_populates="rooms")


class Resident(Base):
    __tablename__ = "residents"
    __table_args__ = (
        CheckConstraint("age >= 0 AND age <= 130", name="ck_resident_valid_age"),
        Index("ix_residents_household_status", "household_id", "status"),
    )

    id = Column(String(64), primary_key=True, index=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    room_id = Column(String(64), ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    room_name = Column(String(128), nullable=False, default="Bedroom 1")
    name = Column(String(128), nullable=False)
    full_name = Column(String(255), nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String(32), nullable=False)
    avatar_url = Column(String(512), nullable=False)
    assigned_device_id = Column(String(64), nullable=False)
    assigned_device_name = Column(String(128), nullable=False)
    status = Column(String(64), nullable=False, default="Active")
    posture = Column(String(64), nullable=False, default="Walking")
    risk_level = Column(String(64), nullable=False, default="Normal")
    heart_rate = Column(Integer, nullable=False, default=72)
    respiration_rate = Column(Integer, nullable=False, default=16)
    sleep_hours = Column(Float, nullable=False, default=7.6)
    inactivity_minutes = Column(Integer, nullable=False, default=5)
    last_update = Column(String(64), nullable=False, default="3s ago")
    coord_x = Column(Float, nullable=False, default=26.0)
    coord_y = Column(Float, nullable=False, default=28.0)
    blood_group = Column(String(16), nullable=False, default="O+")
    mobility_notes = Column(Text, nullable=False, default="")
    medical_conditions_json = Column(Text, nullable=False, default="[]")
    sparkline_json = Column(Text, nullable=False, default="[50,60,70,75]")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    household = relationship("Household", back_populates="residents")
    emergency_contacts = relationship(
        "EmergencyContact", back_populates="resident", cascade="all, delete-orphan"
    )
    activity_events = relationship(
        "ActivityEvent", back_populates="resident", cascade="all, delete-orphan"
    )


class Caregiver(Base):
    __tablename__ = "caregivers"
    __table_args__ = (
        Index("ix_caregivers_household_email", "household_id", "email"),
    )

    id = Column(String(64), primary_key=True, index=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False)
    phone = Column(String(64), nullable=False)
    role = Column(String(64), nullable=False)
    avatar_url = Column(String(512), nullable=False)
    status = Column(String(64), nullable=False, default="On Duty")
    assigned_resident_ids_json = Column(Text, nullable=False, default="[]")
    permissions_json = Column(Text, nullable=False, default="{}")
    notifications_json = Column(Text, nullable=False, default="{}")
    response_rate_percent = Column(Integer, nullable=False, default=98)
    avg_response_time_min = Column(Float, nullable=False, default=1.8)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    household = relationship("Household", back_populates="caregivers")


class Device(Base):
    __tablename__ = "devices"
    __table_args__ = (
        UniqueConstraint("serial_number", name="uq_devices_serial_number"),
        Index("ix_devices_household_status", "household_id", "status"),
    )

    id = Column(String(64), primary_key=True, index=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    room_id = Column(String(64), ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    room_name = Column(String(128), nullable=False)
    name = Column(String(128), nullable=False)
    serial_number = Column(String(128), nullable=False, unique=True)
    model = Column(String(128), nullable=False)
    assigned_resident_id = Column(String(64), nullable=True)
    assigned_resident_name = Column(String(128), nullable=True)
    status = Column(String(32), nullable=False, default="Online")
    signal_strength = Column(Integer, nullable=False, default=96)
    battery_level = Column(Integer, nullable=True, default=100)
    has_battery_backup = Column(Boolean, default=True, nullable=False)
    firmware_version = Column(String(32), nullable=False, default="v4.8.2")
    latest_firmware_version = Column(String(32), nullable=False, default="v4.8.2")
    last_seen = Column(String(64), nullable=False, default="2s ago")
    coord_x = Column(Float, nullable=False, default=50.0)
    coord_y = Column(Float, nullable=False, default=50.0)
    diagnostics_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    household = relationship("Household", back_populates="devices")
    assignments = relationship(
        "DeviceAssignment", back_populates="device", cascade="all, delete-orphan"
    )


class DeviceAssignment(Base):
    __tablename__ = "device_assignments"
    __table_args__ = (
        Index("ix_device_assignments_hh_dev", "household_id", "device_id"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    device_id = Column(String(64), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    resident_id = Column(String(64), ForeignKey("residents.id", ondelete="CASCADE"), nullable=True)
    room_id = Column(String(64), ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True)
    is_primary = Column(Boolean, default=True, nullable=False)
    assigned_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    device = relationship("Device", back_populates="assignments")


class ActivityEvent(Base):
    __tablename__ = "activity_events"
    __table_args__ = (
        Index("ix_activity_events_hh_res", "household_id", "resident_id"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    resident_id = Column(String(64), ForeignKey("residents.id", ondelete="CASCADE"), nullable=False, index=True)
    resident_name = Column(String(128), nullable=False, default="Grandma")
    room_name = Column(String(128), nullable=False)
    activity_type = Column(String(64), nullable=False)  # Walking | Sitting | Standing | Lying | Inactivity
    severity = Column(String(32), nullable=False, default="Normal")
    time_label = Column(String(32), nullable=False)
    duration_label = Column(String(64), nullable=False)
    notes = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    resident = relationship("Resident", back_populates="activity_events")


class FallEvent(Base):
    __tablename__ = "fall_events"
    __table_args__ = (
        CheckConstraint("confidence >= 0 AND confidence <= 100", name="ck_fall_confidence_range"),
        Index("ix_fall_events_hh_status", "household_id", "status"),
    )

    id = Column(String(64), primary_key=True, index=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    resident_id = Column(String(64), ForeignKey("residents.id", ondelete="CASCADE"), nullable=False, index=True)
    resident_name = Column(String(128), nullable=False)
    resident_avatar = Column(String(512), nullable=False)
    room_name = Column(String(128), nullable=False)
    timestamp_label = Column(String(64), nullable=False)
    full_timestamp = Column(String(128), nullable=False)
    confidence = Column(Integer, nullable=False, default=94)
    severity = Column(String(32), nullable=False, default="High")
    status = Column(String(64), nullable=False, default="Acknowledged")
    duration_seconds = Column(Integer, nullable=False, default=18)
    assigned_caregiver_id = Column(String(64), nullable=True)
    assigned_caregiver_name = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    false_alarm_reason = Column(Text, nullable=True)
    ai_explanation = Column(Text, nullable=False)
    impact_velocity_g = Column(Float, nullable=False, default=2.4)
    post_fall_immobility_seconds = Column(Integer, nullable=False, default=18)
    timeline_json = Column(Text, nullable=False, default="[]")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class EmergencyAlert(Base):
    __tablename__ = "emergency_alerts"
    __table_args__ = (
        Index("ix_emergency_alerts_hh_status", "household_id", "status"),
    )

    id = Column(String(64), primary_key=True, index=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    fall_event_id = Column(String(64), nullable=True)
    title = Column(String(255), nullable=False)
    subtitle = Column(Text, nullable=False)
    resident_id = Column(String(64), nullable=False)
    resident_name = Column(String(128), nullable=False)
    resident_avatar = Column(String(512), nullable=False)
    room_name = Column(String(128), nullable=False)
    severity = Column(String(32), nullable=False, default="High")
    status = Column(String(64), nullable=False, default="Acknowledged")
    escalation_stage = Column(Integer, nullable=False, default=1)
    detected_at = Column(String(64), nullable=False)
    acknowledged_by = Column(String(255), nullable=True)
    resolved_at = Column(String(64), nullable=True)
    resolution_notes = Column(Text, nullable=True)
    caregiver_alerts_json = Column(Text, nullable=False, default="[]")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class EmergencyContact(Base):
    __tablename__ = "emergency_contacts"

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    resident_id = Column(String(64), ForeignKey("residents.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    relation = Column(String(128), nullable=False)
    phone = Column(String(64), nullable=False)
    priority = Column(Integer, nullable=False, default=1)
    notify_sms = Column(Boolean, default=True, nullable=False)
    notify_call = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    resident = relationship("Resident", back_populates="emergency_contacts")


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_hh_read", "household_id", "read"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    time_label = Column(String(32), nullable=False)
    notif_type = Column(String(32), nullable=False, default="info")
    read = Column(Boolean, default=False, nullable=False)
    link = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    plan_id = Column(String(32), nullable=False, default="pro")  # essential | pro | enterprise
    plan_name = Column(String(128), nullable=False, default="EPO Home Pro")
    price_inr = Column(Integer, nullable=False, default=699)
    price_eur = Column(Integer, nullable=False, default=19)
    max_residents = Column(Integer, nullable=False, default=4)
    max_devices = Column(Integer, nullable=False, default=8)
    status = Column(String(64), nullable=False, default="Active")
    currency_region = Column(String(16), nullable=False, default="IN")
    payment_method_label = Column(String(255), nullable=False, default="UPI AutoPay / Visa •••• 4821")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (
        Index("ix_payments_household_date", "household_id", "billing_date"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    subscription_id = Column(String(64), ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True)
    billing_date = Column(String(64), nullable=False)
    plan_name = Column(String(128), nullable=False)
    amount_inr = Column(Integer, nullable=False)
    amount_eur = Column(Integer, nullable=False)
    status = Column(String(32), nullable=False, default="Paid")
    payment_method = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_hh_action", "household_id", "action"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=True, index=True)
    actor_user_id = Column(String(64), nullable=True, index=True)
    actor_email = Column(String(255), nullable=False)
    action = Column(String(128), nullable=False)
    resource_type = Column(String(64), nullable=False)
    resource_id = Column(String(128), nullable=False)
    ip_address = Column(String(64), nullable=False, default="127.0.0.1")
    metadata_json = Column(Text, nullable=False, default="{}")
    encrypted_payload = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ConsentRecord(Base):
    __tablename__ = "consent_records"
    __table_args__ = (
        Index("ix_consent_records_hh_reg", "household_id", "regulation"),
    )

    id = Column(String(64), primary_key=True)
    household_id = Column(String(64), ForeignKey("households.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    resident_id = Column(String(64), ForeignKey("residents.id", ondelete="CASCADE"), nullable=True)
    regulation = Column(String(64), nullable=False, default="INDIA_DPDP_2023_AND_EU_GDPR")
    point_cloud_only_mode = Column(Boolean, default=True, nullable=False)
    gdpr_dpdp_consent = Column(Boolean, default=True, nullable=False)
    anonymize_analytics = Column(Boolean, default=True, nullable=False)
    retention_days = Column(Integer, default=90, nullable=False)
    granted_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
