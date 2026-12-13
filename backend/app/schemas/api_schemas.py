from typing import Any, Literal
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=255)
    phone: str = Field(default="", max_length=64)
    role: Literal[
        "household_owner",
        "primary_caregiver",
        "secondary_caregiver",
        "family_viewer",
        "epo_admin",
    ] = "household_owner"
    household_name: str | None = "My EPO Household"
    region_code: Literal["IN", "EU"] = "IN"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=4, max_length=128)


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class VerifyEmailRequest(BaseModel):
    email: EmailStr
    verification_token: str


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    email: EmailStr
    reset_token: str
    new_password: str = Field(min_length=8, max_length=128)


class UserProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    role_title: str | None = None
    two_factor_enabled: bool | None = None
    biometric_login: bool | None = None
    session_timeout_minutes: int | None = None


class HouseholdUpdateRequest(BaseModel):
    name: str | None = None
    address: str | None = None
    emergency_number: str | None = None
    timezone: str | None = None
    language: str | None = None
    voice_call_escalation_delay_sec: int | None = None
    inactivity_threshold_minutes: int | None = None


class ResidentCreateRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    name: str = Field(min_length=1, max_length=128)
    full_name: str = Field(min_length=2, max_length=255)
    age: int = Field(ge=40, le=125)
    gender: Literal["Female", "Male", "Other"]
    avatar: str | None = None
    room: str = "Bedroom 2"
    assignedDeviceId: str = "dev-001"
    assignedDeviceName: str = "EPO Sense #001"
    bloodGroup: str = "O+"
    mobilityNotes: str = ""
    posture: str = "Sitting"


class ResidentUpdateRequest(BaseModel):
    name: str | None = None
    full_name: str | None = None
    age: int | None = Field(default=None, ge=40, le=125)
    gender: str | None = None
    room: str | None = None
    assignedDeviceId: str | None = None
    assignedDeviceName: str | None = None
    bloodGroup: str | None = None
    mobilityNotes: str | None = None
    posture: str | None = None
    heartRate: int | None = None
    respirationRate: int | None = None
    coord_x: float | None = None
    coord_y: float | None = None


class PostureRoomUpdateRequest(BaseModel):
    posture: Literal["Walking", "Sitting", "Standing", "Lying", "Inactivity"]
    room: str
    coordinates: dict[str, float] | None = None


class FallEventCreateRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    residentId: str
    room: str
    severity: Literal["High", "Medium", "Low"] = "High"
    confidence: int = Field(default=94, ge=50, le=100)
    notes: str = ""


class FallAcknowledgeRequest(BaseModel):
    actor_name: str = "Anantha Padmanabhan"


class FallResolveRequest(BaseModel):
    notes: str = "Resident assisted and verified safe."


class FallFalseAlarmRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class FallAssignCaregiverRequest(BaseModel):
    caregiver_id: str


class EmergencyResolveRequest(BaseModel):
    resolution_notes: str = Field(min_length=3, max_length=500)


class DeviceCreateRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    name: str = Field(min_length=2, max_length=128)
    serialNumber: str = Field(min_length=4, max_length=128)
    model: str = "EPO Sense Pro 60GHz"
    room: str = "Bedroom 2"
    assignedResidentId: str | None = None


class CaregiverInviteRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    name: str = Field(min_length=2, max_length=255)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=64)
    role: str = "Primary Caregiver"
    assignedResidentIds: list[str] = []


class CaregiverToggleRequest(BaseModel):
    key: str


class AiPromptRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    prompt: str = Field(min_length=1, max_length=1000)


class SubscriptionChangeRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    plan_id: Literal["essential", "pro", "enterprise"]


class CurrencyRegionUpdateRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    currency_region: Literal["IN", "EU"]


class ConsentUpdateRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    point_cloud_only_mode: bool | None = None
    gdpr_dpdp_consent: bool | None = None
    anonymize_analytics: bool | None = None
    retention_days: int | None = Field(default=None, ge=7, le=3650)


class IoTTelemetryIngestRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    device_id: str
    room: str
    heart_rate_bpm: int = Field(ge=30, le=220)
    respiration_rpm: int = Field(ge=5, le=60)
    signal_strength: int = Field(ge=0, le=100)
    z_centroid_meters: float = 1.35
    point_cloud_points: int = 160


class DeviceProvisionRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    device_id: str
    serial_number: str
    uart_baud_rate: int = 921600
    frame_rate_hz: int = Field(default=10, ge=1, le=20)


class SimulatorTriggerRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    device_id: str = "dev-1"
    resident_id: str = "res-1"
    room_name: str = "Bedroom 1"
    scenario_type: Literal[
        "walking",
        "sitting",
        "standing",
        "lying",
        "inactivity",
        "possible_fall",
        "device_offline",
        "battery_alert",
    ] = "walking"


class MQTTConnectivityRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    cloud_connected: bool


class OTAUpdateScheduleRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    device_id: str = "dev-1"
    target_version: str = "v4.9.0-iwrl6432-edge"


class ModelVersionSwitchRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    model_version: str


class RadarInferenceRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    room_name: str = "Bedroom 1"
    is_simulated: bool = True
    centroid_z_m: float = 1.25
    vertical_velocity_mps: float = -0.05
    vertical_accel_mps2: float = 0.12
    height_drop_ratio: float = 0.96
    doppler_spread_mps: float = 0.85
    bbox_aspect_ratio: float = 0.45
    point_cloud_density: int = 135
    post_impact_motion_index: float = 0.65
    inactivity_duration_sec: float = 5.0
    snr_mean_db: float = 18.5
    missing_frame_ratio: float = 0.0


class PaymentCheckoutSessionRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    plan_id: Literal["essential", "pro", "enterprise"] = "pro"
    region: Literal["IN", "EU"] = "IN"


class MobilePushTokenRegisterRequest(BaseModel):
    household_id: str = "hh-trivandrum"
    expo_push_token: str = "ExponentPushToken[EPO-Caregiver-Device-001]"
    platform: Literal["ios", "android"] = "android"
    device_model: str = "Pixel 9 Pro / iPhone 16 Pro"


