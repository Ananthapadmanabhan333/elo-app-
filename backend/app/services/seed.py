import json
from sqlalchemy.orm import Session
from backend.app.core.security import encrypt_sensitive_data, hash_password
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


def seed_database(db: Session) -> None:
    """Idempotently seeds development & enterprise demo data across all 17 relational tables."""
    if db.query(User).filter(User.email == "anantha.p@epo-health.in").first():
        return

    default_pw = hash_password("EPO@Care2026!")
    admin_pw = hash_password("EPO@Admin2026!")

    # 1. Users (Covering all 5 required RBAC roles + isolated tenant owner)
    users = [
        User(
            id="usr-anantha",
            email="anantha.p@epo-health.in",
            hashed_password=default_pw,
            full_name="Anantha Padmanabhan",
            phone="+91 98470 41200",
            role_title="Household Owner",
            avatar_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            platform_role="household_owner",
            cognito_sub="cognito-sub-anantha-001",
            email_verified=True,
        ),
        User(
            id="usr-priya",
            email="priya.menon@munich-care.eu",
            hashed_password=default_pw,
            full_name="Priya Menon",
            phone="+49 151 2345 6789",
            role_title="Primary Caregiver",
            avatar_url="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80",
            platform_role="primary_caregiver",
            cognito_sub="cognito-sub-priya-002",
            email_verified=True,
        ),
        User(
            id="usr-kavitha",
            email="kavitha.rn@trivandrumhomecare.in",
            hashed_password=default_pw,
            full_name="Nurse Kavitha Nair, RN",
            phone="+91 94471 88920",
            role_title="Secondary Caregiver",
            avatar_url="https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=200&q=80",
            platform_role="secondary_caregiver",
            cognito_sub="cognito-sub-kavitha-003",
            email_verified=True,
        ),
        User(
            id="usr-meera",
            email="dr.meera@kimshealth.org",
            hashed_password=default_pw,
            full_name="Dr. Meera Krishnan, MD",
            phone="+91 471 294 1000",
            role_title="Family Viewer / Geriatrician",
            avatar_url="https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=200&q=80",
            platform_role="family_viewer",
            cognito_sub="cognito-sub-meera-004",
            email_verified=True,
        ),
        User(
            id="usr-admin",
            email="admin@epo-platform.io",
            hashed_password=admin_pw,
            full_name="EPO Platform Administrator",
            phone="+49 89 1234 5600",
            role_title="EPO Administrator",
            avatar_url="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80",
            platform_role="epo_admin",
            cognito_sub="cognito-sub-admin-005",
            email_verified=True,
        ),
        User(
            id="usr-isolated-eu",
            email="hans.weber@munich-care.eu",
            hashed_password=default_pw,
            full_name="Hans Weber",
            phone="+49 89 9988 7766",
            role_title="Household Owner",
            avatar_url="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
            platform_role="household_owner",
            cognito_sub="cognito-sub-hans-006",
            email_verified=True,
        ),
    ]
    db.add_all(users)
    db.flush()

    # 2. Households
    hh_trivandrum = Household(
        id="hh-trivandrum",
        name="Home – Trivandrum",
        city="Trivandrum, Kerala",
        country="India",
        region_code="IN",
        address="Plot 42, Kowdiar Gardens, Thiruvananthapuram, KL 695003, India",
        emergency_number="108 (India Emergency Medical Dispatch)",
        timezone="Asia/Kolkata (IST, UTC+05:30)",
        language="English (India)",
        owner_id="usr-anantha",
    )
    hh_munich = Household(
        id="hh-munich",
        name="Residence – Munich (EU)",
        city="Munich, Bavaria",
        country="Germany (EU)",
        region_code="EU",
        address="Maximilianstraße 18, 80539 München, Germany (EU)",
        emergency_number="112 (European Emergency Number)",
        timezone="Europe/Berlin (CET, UTC+01:00)",
        language="English (EU)",
        owner_id="usr-anantha",
    )
    hh_isolated = Household(
        id="hh-berlin-isolated",
        name="Weber Apartment – Berlin",
        city="Berlin",
        country="Germany (EU)",
        region_code="EU",
        address="Friedrichstraße 101, 10117 Berlin, Germany",
        emergency_number="112 (European Emergency Number)",
        timezone="Europe/Berlin (CET, UTC+01:00)",
        language="Deutsch (DE)",
        owner_id="usr-isolated-eu",
    )
    db.add_all([hh_trivandrum, hh_munich, hh_isolated])
    db.flush()

    # 3. Household Members
    memberships = [
        HouseholdMember(id="hm-1", household_id="hh-trivandrum", user_id="usr-anantha", role="household_owner"),
        HouseholdMember(id="hm-2", household_id="hh-trivandrum", user_id="usr-priya", role="primary_caregiver"),
        HouseholdMember(id="hm-3", household_id="hh-trivandrum", user_id="usr-kavitha", role="secondary_caregiver"),
        HouseholdMember(id="hm-4", household_id="hh-trivandrum", user_id="usr-meera", role="family_viewer"),
        HouseholdMember(id="hm-5", household_id="hh-munich", user_id="usr-anantha", role="household_owner"),
        HouseholdMember(id="hm-6", household_id="hh-munich", user_id="usr-priya", role="primary_caregiver"),
        HouseholdMember(id="hm-7", household_id="hh-berlin-isolated", user_id="usr-isolated-eu", role="household_owner"),
    ]
    db.add_all(memberships)

    # 4. Rooms
    rooms = [
        Room(id="rm-tv-bed1", household_id="hh-trivandrum", name="Bedroom 1", room_type="bedroom"),
        Room(id="rm-tv-bed2", household_id="hh-trivandrum", name="Bedroom 2", room_type="bedroom"),
        Room(id="rm-tv-kit", household_id="hh-trivandrum", name="Kitchen", room_type="kitchen"),
        Room(id="rm-tv-liv", household_id="hh-trivandrum", name="Living Room", room_type="living"),
        Room(id="rm-tv-bath", household_id="hh-trivandrum", name="Bathroom", room_type="bathroom"),
        Room(id="rm-mu-bed1", household_id="hh-munich", name="Bedroom 1", room_type="bedroom"),
        Room(id="rm-mu-liv", household_id="hh-munich", name="Living Room", room_type="living"),
    ]
    db.add_all(rooms)
    db.flush()

    # 5. Residents
    grandma = Resident(
        id="res-grandma",
        household_id="hh-trivandrum",
        room_id="rm-tv-bed1",
        room_name="Bedroom 1",
        name="Grandma",
        full_name="Lakshmi Amma (Grandma)",
        age=72,
        gender="Female",
        avatar_url="https://images.unsplash.com/photo-1581579438747-1dc8d17bbce4?auto=format&fit=crop&w=240&q=80",
        assigned_device_id="dev-001",
        assigned_device_name="EPO Sense #001",
        status="Active",
        posture="Walking",
        risk_level="Normal",
        heart_rate=72,
        respiration_rate=16,
        sleep_hours=7.8,
        inactivity_minutes=4,
        last_update="3s ago",
        coord_x=26.0,
        coord_y=28.0,
        blood_group="O+",
        mobility_notes="Independent indoor walker; prefers cane support during late evening bathroom visits.",
        medical_conditions_json=json.dumps(
            ["Mild Osteoarthritis", "Controlled Hypertension", "Post-Catheterization Follow-up"]
        ),
        sparkline_json=json.dumps([32, 45, 38, 62, 54, 78, 68, 84, 72, 90]),
    )
    grandpa = Resident(
        id="res-grandpa",
        household_id="hh-trivandrum",
        room_id="rm-tv-liv",
        room_name="Living Room",
        name="Grandpa",
        full_name="Raghavan Nair (Grandpa)",
        age=75,
        gender="Male",
        avatar_url="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80",
        assigned_device_id="dev-002",
        assigned_device_name="EPO Sense #002",
        status="Active",
        posture="Sitting",
        risk_level="Normal",
        heart_rate=68,
        respiration_rate=14,
        sleep_hours=7.4,
        inactivity_minutes=18,
        last_update="5s ago",
        coord_x=56.0,
        coord_y=66.0,
        blood_group="B+",
        mobility_notes="Advised to pause 10 seconds when rising from sofa or bed to prevent dizziness.",
        medical_conditions_json=json.dumps(
            ["Type 2 Diabetes (Managed)", "Mild Orthostatic Hypotension"]
        ),
        sparkline_json=json.dumps([28, 34, 48, 42, 58, 51, 66, 60, 74, 69]),
    )
    db.add_all([grandma, grandpa])
    db.flush()

    # 6. Emergency Contacts
    contacts = [
        EmergencyContact(
            id="ec-1",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            name="Anantha Padmanabhan",
            relation="Grandson (Primary Caregiver)",
            phone="+91 98470 41200",
            priority=1,
            notify_sms=True,
            notify_call=True,
        ),
        EmergencyContact(
            id="ec-2",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            name="Dr. Meera Krishnan (KIMS Health)",
            relation="Geriatric Physician",
            phone="+91 471 294 1000",
            priority=2,
            notify_sms=True,
            notify_call=False,
        ),
        EmergencyContact(
            id="ec-3",
            household_id="hh-trivandrum",
            resident_id="res-grandpa",
            name="Anantha Padmanabhan",
            relation="Grandson (Primary Caregiver)",
            phone="+91 98470 41200",
            priority=1,
            notify_sms=True,
            notify_call=True,
        ),
        EmergencyContact(
            id="ec-4",
            household_id="hh-trivandrum",
            resident_id="res-grandpa",
            name="Priya Menon",
            relation="Daughter",
            phone="+49 151 2345 6789",
            priority=2,
            notify_sms=True,
            notify_call=True,
        ),
    ]
    db.add_all(contacts)

    # 7. Activity Events
    activities = [
        ActivityEvent(
            id="act-1",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            resident_name="Grandma",
            room_name="Bedroom 1",
            activity_type="Walking",
            severity="Normal",
            time_label="14:45",
            duration_label="12 mins",
            notes="Steady gait velocity (0.88 m/s) after afternoon check-in.",
        ),
        ActivityEvent(
            id="act-2",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            resident_name="Grandma",
            room_name="Bedroom 1",
            activity_type="Lying",
            severity="High",
            time_label="14:32",
            duration_label="18 secs",
            notes="Slip near bedside rug detected by EPO Sense #001 (FALL-10293). Assisted promptly.",
        ),
        ActivityEvent(
            id="act-3",
            household_id="hh-trivandrum",
            resident_id="res-grandpa",
            resident_name="Grandpa",
            room_name="Living Room",
            activity_type="Inactivity",
            severity="Medium",
            time_label="11:50",
            duration_label="42 mins",
            notes="Prolonged afternoon stillness flagged as Medium alert; confirmed resting.",
        ),
        ActivityEvent(
            id="act-4",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            resident_name="Grandma",
            room_name="Kitchen",
            activity_type="Walking",
            severity="Normal",
            time_label="09:21",
            duration_label="28 mins",
            notes="Morning tea routine; normal stride symmetry.",
        ),
    ]
    db.add_all(activities)

    # 8. Devices & Assignments
    devices = [
        Device(
            id="dev-001",
            household_id="hh-trivandrum",
            room_id="rm-tv-liv",
            room_name="Living Room",
            name="EPO Sense #001",
            serial_number="EPO-SN-60G-884101",
            model="EPO Sense Pro 60GHz",
            assigned_resident_id="res-grandma",
            assigned_resident_name="Grandma",
            status="Online",
            signal_strength=98,
            battery_level=100,
            has_battery_backup=True,
            firmware_version="v4.8.2",
            latest_firmware_version="v4.8.2",
            last_seen="2s ago",
            coord_x=52.0,
            coord_y=74.0,
            diagnostics_json=json.dumps(
                {
                    "radarFrequencyGhz": 60.5,
                    "pointCloudDensity": "Optimal",
                    "latencyMs": 14,
                    "packetLossPercent": 0.02,
                    "cpuTempCelsius": 41.2,
                    "uptimePercent": 99.98,
                    "lastCalibrationDate": "Oct 28, 2026",
                    "mountingHeightMeters": 2.35,
                    "fovDegrees": 120,
                }
            ),
        ),
        Device(
            id="dev-002",
            household_id="hh-trivandrum",
            room_id="rm-tv-bed1",
            room_name="Bedroom 1",
            name="EPO Sense #002",
            serial_number="EPO-SN-60G-884102",
            model="EPO Sense Pro 60GHz",
            assigned_resident_id="res-grandpa",
            assigned_resident_name="Grandpa",
            status="Online",
            signal_strength=95,
            battery_level=96,
            has_battery_backup=True,
            firmware_version="v4.8.2",
            latest_firmware_version="v4.8.2",
            last_seen="4s ago",
            coord_x=24.0,
            coord_y=20.0,
            diagnostics_json=json.dumps(
                {
                    "radarFrequencyGhz": 60.4,
                    "pointCloudDensity": "Optimal",
                    "latencyMs": 18,
                    "packetLossPercent": 0.05,
                    "cpuTempCelsius": 42.0,
                    "uptimePercent": 99.94,
                    "lastCalibrationDate": "Oct 26, 2026",
                    "mountingHeightMeters": 2.4,
                    "fovDegrees": 120,
                }
            ),
        ),
        Device(
            id="dev-003",
            household_id="hh-trivandrum",
            room_id="rm-tv-bath",
            room_name="Bathroom",
            name="EPO Sense #003",
            serial_number="EPO-SN-IP67-884103",
            model="EPO Sense Bath IP67",
            assigned_resident_id="res-grandma",
            assigned_resident_name="Grandma",
            status="Online",
            signal_strength=92,
            battery_level=91,
            has_battery_backup=True,
            firmware_version="v4.8.0",
            latest_firmware_version="v4.8.2",
            last_seen="7s ago",
            coord_x=82.0,
            coord_y=74.0,
            diagnostics_json=json.dumps(
                {
                    "radarFrequencyGhz": 60.2,
                    "pointCloudDensity": "Optimal",
                    "latencyMs": 21,
                    "packetLossPercent": 0.08,
                    "cpuTempCelsius": 39.8,
                    "uptimePercent": 99.89,
                    "lastCalibrationDate": "Oct 20, 2026",
                    "mountingHeightMeters": 2.2,
                    "fovDegrees": 110,
                }
            ),
        ),
        Device(
            id="dev-004",
            household_id="hh-trivandrum",
            room_id="rm-tv-kit",
            room_name="Kitchen",
            name="EPO Sense #004",
            serial_number="EPO-SN-60G-884104",
            model="EPO Sense Pro 60GHz",
            assigned_resident_id="res-grandpa",
            assigned_resident_name="Grandpa",
            status="Online",
            signal_strength=89,
            battery_level=88,
            has_battery_backup=True,
            firmware_version="v4.8.2",
            latest_firmware_version="v4.8.2",
            last_seen="9s ago",
            coord_x=22.0,
            coord_y=74.0,
            diagnostics_json=json.dumps(
                {
                    "radarFrequencyGhz": 60.5,
                    "pointCloudDensity": "Optimal",
                    "latencyMs": 24,
                    "packetLossPercent": 0.11,
                    "cpuTempCelsius": 43.1,
                    "uptimePercent": 99.82,
                    "lastCalibrationDate": "Oct 19, 2026",
                    "mountingHeightMeters": 2.3,
                    "fovDegrees": 120,
                }
            ),
        ),
    ]
    db.add_all(devices)
    db.flush()

    assignments = [
        DeviceAssignment(
            id="da-1",
            household_id="hh-trivandrum",
            device_id="dev-001",
            resident_id="res-grandma",
            room_id="rm-tv-liv",
            is_primary=True,
        ),
        DeviceAssignment(
            id="da-2",
            household_id="hh-trivandrum",
            device_id="dev-002",
            resident_id="res-grandpa",
            room_id="rm-tv-bed1",
            is_primary=True,
        ),
    ]
    db.add_all(assignments)

    # 9. Caregivers
    caregivers = [
        Caregiver(
            id="cg-anantha",
            household_id="hh-trivandrum",
            user_id="usr-anantha",
            name="Anantha Padmanabhan",
            email="anantha.p@epo-health.in",
            phone="+91 98470 41200",
            role="Household Owner",
            avatar_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            status="On Duty",
            assigned_resident_ids_json=json.dumps(["res-grandma", "res-grandpa"]),
            permissions_json=json.dumps(
                {
                    "acknowledgeEmergencies": True,
                    "manageDevices": True,
                    "editResidents": True,
                    "viewAnalytics": True,
                    "manageBilling": True,
                }
            ),
            notifications_json=json.dumps(
                {"push": True, "sms": True, "whatsapp": True, "voiceCallOnHighRisk": True}
            ),
            response_rate_percent=99,
            avg_response_time_min=1.4,
        ),
        Caregiver(
            id="cg-priya",
            household_id="hh-trivandrum",
            user_id="usr-priya",
            name="Priya Menon",
            email="priya.menon@munich-care.eu",
            phone="+49 151 2345 6789",
            role="Primary Caregiver",
            avatar_url="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80",
            status="Available",
            assigned_resident_ids_json=json.dumps(["res-grandma", "res-grandpa"]),
            permissions_json=json.dumps(
                {
                    "acknowledgeEmergencies": True,
                    "manageDevices": True,
                    "editResidents": True,
                    "viewAnalytics": True,
                    "manageBilling": False,
                }
            ),
            notifications_json=json.dumps(
                {"push": True, "sms": True, "whatsapp": True, "voiceCallOnHighRisk": True}
            ),
            response_rate_percent=96,
            avg_response_time_min=2.1,
        ),
        Caregiver(
            id="cg-nurse",
            household_id="hh-trivandrum",
            user_id="usr-kavitha",
            name="Nurse Kavitha Nair, RN",
            email="kavitha.rn@trivandrumhomecare.in",
            phone="+91 94471 88920",
            role="Medical Specialist",
            avatar_url="https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=200&q=80",
            status="On Duty",
            assigned_resident_ids_json=json.dumps(["res-grandma"]),
            permissions_json=json.dumps(
                {
                    "acknowledgeEmergencies": True,
                    "manageDevices": False,
                    "editResidents": True,
                    "viewAnalytics": True,
                    "manageBilling": False,
                }
            ),
            notifications_json=json.dumps(
                {"push": True, "sms": True, "whatsapp": False, "voiceCallOnHighRisk": True}
            ),
            response_rate_percent=98,
            avg_response_time_min=1.9,
        ),
        Caregiver(
            id="cg-dr-meera",
            household_id="hh-trivandrum",
            user_id="usr-meera",
            name="Dr. Meera Krishnan, MD",
            email="dr.meera@kimshealth.org",
            phone="+91 471 294 1000",
            role="Medical Specialist",
            avatar_url="https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=200&q=80",
            status="Available",
            assigned_resident_ids_json=json.dumps(["res-grandma", "res-grandpa"]),
            permissions_json=json.dumps(
                {
                    "acknowledgeEmergencies": False,
                    "manageDevices": False,
                    "editResidents": False,
                    "viewAnalytics": True,
                    "manageBilling": False,
                }
            ),
            notifications_json=json.dumps(
                {"push": True, "sms": False, "whatsapp": False, "voiceCallOnHighRisk": False}
            ),
            response_rate_percent=92,
            avg_response_time_min=4.2,
        ),
    ]
    db.add_all(caregivers)

    # 10. Fall Events
    fall_events = [
        FallEvent(
            id="FALL-10293",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            resident_name="Grandma",
            resident_avatar=grandma.avatar_url,
            room_name="Bedroom 1",
            timestamp_label="Oct 31, 14:32",
            full_timestamp="Oct 31, 2026, 14:32:15",
            confidence=94,
            severity="High",
            status="Acknowledged",
            duration_seconds=18,
            assigned_caregiver_id="cg-anantha",
            assigned_caregiver_name="Anantha Padmanabhan",
            notes="Grandma slipped slightly while reaching for reading glasses by the bedside rug. No head impact.",
            ai_explanation="EPO Sense #001 60GHz mmWave radar detected a rapid vertical center-of-mass descent (1.42m to 0.28m within 0.65s) near the Bedroom 1 bedside zone with 94% AI confidence. Post-fall micro-Doppler respiratory waveform remained stable at 16 rpm.",
            impact_velocity_g=2.4,
            post_fall_immobility_seconds=18,
            timeline_json=json.dumps(
                [
                    {"id": "tl-1", "time": "14:32:15", "label": "Fall detected (AI)", "type": "detection"},
                    {"id": "tl-2", "time": "14:32:20", "label": "Alert sent to caregivers", "type": "notification"},
                    {
                        "id": "tl-3",
                        "time": "14:33:05",
                        "label": "Acknowledged by Anantha",
                        "actor": "Anantha Padmanabhan",
                        "type": "acknowledgement",
                    },
                    {
                        "id": "tl-4",
                        "time": "14:35:40",
                        "label": "Marked as resolved",
                        "actor": "Anantha Padmanabhan",
                        "type": "resolution",
                    },
                ]
            ),
        ),
        FallEvent(
            id="FALL-10291",
            household_id="hh-trivandrum",
            resident_id="res-grandpa",
            resident_name="Grandpa",
            resident_avatar=grandpa.avatar_url,
            room_name="Living Room",
            timestamp_label="Oct 29, 10:17",
            full_timestamp="Oct 29, 2026, 10:17:08",
            confidence=88,
            severity="Medium",
            status="Resolved",
            duration_seconds=12,
            assigned_caregiver_id="cg-anantha",
            assigned_caregiver_name="Anantha Padmanabhan",
            notes="Orthostatic balance loss while standing from sofa; steadied onto knee and stood up safely.",
            ai_explanation="EPO Sense #002 detected an abrupt sit-to-stand balance dip in the Living Room. Resident recovered to sitting posture within 12 seconds without secondary impact.",
            impact_velocity_g=1.7,
            post_fall_immobility_seconds=12,
            timeline_json=json.dumps(
                [
                    {"id": "tl-21", "time": "10:17:08", "label": "Fall detected (AI)", "type": "detection"},
                    {"id": "tl-22", "time": "10:17:14", "label": "Alert sent to caregivers", "type": "notification"},
                    {
                        "id": "tl-23",
                        "time": "10:18:02",
                        "label": "Acknowledged by Anantha",
                        "actor": "Anantha Padmanabhan",
                        "type": "acknowledgement",
                    },
                    {
                        "id": "tl-24",
                        "time": "10:21:30",
                        "label": "Marked as resolved",
                        "actor": "Anantha Padmanabhan",
                        "type": "resolution",
                    },
                ]
            ),
        ),
        FallEvent(
            id="FALL-10288",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            resident_name="Grandma",
            resident_avatar=grandma.avatar_url,
            room_name="Bathroom",
            timestamp_label="Oct 27, 19:05",
            full_timestamp="Oct 27, 2026, 19:05:42",
            confidence=91,
            severity="High",
            status="False Alarm",
            duration_seconds=9,
            assigned_caregiver_id="cg-priya",
            assigned_caregiver_name="Priya Menon",
            false_alarm_reason="Dropped heavy laundry basket / bucket onto floor tile.",
            notes="Marked as false alarm after voice verification; recalibrated bathroom floor reflection filter.",
            ai_explanation="Rapid downward motion signature detected in Bathroom zone. Subsequent upright walking trajectory confirmed resident remained standing while an object hit the floor.",
            impact_velocity_g=2.1,
            post_fall_immobility_seconds=0,
            timeline_json=json.dumps(
                [
                    {"id": "tl-31", "time": "19:05:42", "label": "Fall detected (AI)", "type": "detection"},
                    {"id": "tl-32", "time": "19:05:47", "label": "Alert sent to caregivers", "type": "notification"},
                    {
                        "id": "tl-33",
                        "time": "19:06:30",
                        "label": "Verified as False Alarm by Priya Menon",
                        "actor": "Priya Menon",
                        "type": "false_alarm",
                    },
                ]
            ),
        ),
        FallEvent(
            id="FALL-10285",
            household_id="hh-trivandrum",
            resident_id="res-grandpa",
            resident_name="Grandpa",
            resident_avatar=grandpa.avatar_url,
            room_name="Bedroom 2",
            timestamp_label="Oct 25, 08:44",
            full_timestamp="Oct 25, 2026, 08:44:19",
            confidence=86,
            severity="Medium",
            status="Resolved",
            duration_seconds=15,
            assigned_caregiver_id="cg-anantha",
            assigned_caregiver_name="Anantha Padmanabhan",
            notes="Low-speed kneel while picking up book near wardrobe.",
            ai_explanation="Controlled descent to floor level detected in Bedroom 2 with 86% confidence. Vitals remained within baseline.",
            impact_velocity_g=1.5,
            post_fall_immobility_seconds=15,
            timeline_json=json.dumps(
                [
                    {"id": "tl-41", "time": "08:44:19", "label": "Fall detected (AI)", "type": "detection"},
                    {
                        "id": "tl-42",
                        "time": "08:45:10",
                        "label": "Acknowledged & Resolved by Anantha",
                        "actor": "Anantha Padmanabhan",
                        "type": "resolution",
                    },
                ]
            ),
        ),
        FallEvent(
            id="FALL-10279",
            household_id="hh-trivandrum",
            resident_id="res-grandma",
            resident_name="Grandma",
            resident_avatar=grandma.avatar_url,
            room_name="Kitchen",
            timestamp_label="Oct 17, 16:12",
            full_timestamp="Oct 17, 2026, 16:12:51",
            confidence=92,
            severity="High",
            status="Resolved",
            duration_seconds=21,
            assigned_caregiver_id="cg-nurse",
            assigned_caregiver_name="Nurse Kavitha Nair",
            notes="Wet floor slip near kitchen counter; anti-skid mat installed afterward.",
            ai_explanation="High-confidence slip trajectory detected in Kitchen. Nurse Kavitha arrived within 2 minutes and completed vitals check.",
            impact_velocity_g=2.3,
            post_fall_immobility_seconds=21,
            timeline_json=json.dumps(
                [
                    {"id": "tl-51", "time": "16:12:51", "label": "Fall detected (AI)", "type": "detection"},
                    {
                        "id": "tl-52",
                        "time": "16:14:40",
                        "label": "Acknowledged & Assisted by Nurse Kavitha",
                        "actor": "Nurse Kavitha Nair",
                        "type": "resolution",
                    },
                ]
            ),
        ),
    ]
    db.add_all(fall_events)

    # 11. Emergency Alerts
    alerts = [
        EmergencyAlert(
            id="EMG-9041",
            household_id="hh-trivandrum",
            fall_event_id="FALL-10293",
            title="High-Confidence Fall Detected — Bedroom 1",
            subtitle="EPO Sense #001 detected sudden vertical descent (94% AI confidence). Post-fall breathing normal (16 rpm).",
            resident_id="res-grandma",
            resident_name="Grandma",
            resident_avatar=grandma.avatar_url,
            room_name="Bedroom 1",
            severity="High",
            status="Acknowledged",
            escalation_stage=1,
            detected_at="Today, 14:32:15",
            acknowledged_by="Anantha Padmanabhan (within 50s)",
            caregiver_alerts_json=json.dumps(
                [
                    {
                        "caregiverName": "Anantha Padmanabhan",
                        "channel": "Push",
                        "deliveryStatus": "Answered",
                        "time": "14:32:20",
                    },
                    {
                        "caregiverName": "Anantha Padmanabhan",
                        "channel": "Voice Call",
                        "deliveryStatus": "Answered",
                        "time": "14:32:35",
                    },
                    {
                        "caregiverName": "Priya Menon",
                        "channel": "WhatsApp",
                        "deliveryStatus": "Delivered",
                        "time": "14:32:22",
                    },
                ]
            ),
        ),
        EmergencyAlert(
            id="EMG-9038",
            household_id="hh-trivandrum",
            title="Prolonged Inactivity Warning — Living Room",
            subtitle="Grandpa remained stationary in Living Room armchair for 42 minutes during active daytime window.",
            resident_id="res-grandpa",
            resident_name="Grandpa",
            resident_avatar=grandpa.avatar_url,
            room_name="Living Room",
            severity="Medium",
            status="Resolved",
            escalation_stage=1,
            detected_at="Today, 11:50:10",
            acknowledged_by="Anantha Padmanabhan",
            resolved_at="Today, 11:54:00",
            resolution_notes="Confirmed Grandpa was taking a light mid-day nap while reading.",
            caregiver_alerts_json=json.dumps(
                [
                    {
                        "caregiverName": "Anantha Padmanabhan",
                        "channel": "Push",
                        "deliveryStatus": "Delivered",
                        "time": "11:50:12",
                    }
                ]
            ),
        ),
    ]
    db.add_all(alerts)

    # 12. Notifications
    notifs = [
        Notification(
            id="notif-1",
            household_id="hh-trivandrum",
            user_id="usr-anantha",
            title="Fall Event FALL-10293 Acknowledged",
            description="Grandma (Bedroom 1) — High confidence (94%) fall alert acknowledged by Anantha.",
            time_label="14:33",
            notif_type="emergency",
            read=False,
            link="/fall-events?eventId=FALL-10293",
        ),
        Notification(
            id="notif-2",
            household_id="hh-trivandrum",
            user_id="usr-anantha",
            title="Prolonged Inactivity Logged",
            description="Grandpa was stationary in Living Room for 42 mins at 11:50 AM.",
            time_label="11:50",
            notif_type="warning",
            read=False,
            link="/emergency-centre",
        ),
        Notification(
            id="notif-3",
            household_id="hh-trivandrum",
            user_id="usr-anantha",
            title="Firmware Update Available (v4.8.2)",
            description="EPO Sense #003 (Bathroom) has an optional radar reflection patch ready.",
            time_label="09:15",
            notif_type="info",
            read=True,
            link="/devices",
        ),
    ]
    db.add_all(notifs)

    # 13. Subscriptions & Payments
    sub_tv = Subscription(
        id="sub-trivandrum",
        household_id="hh-trivandrum",
        plan_id="pro",
        plan_name="EPO Home Pro",
        price_inr=699,
        price_eur=19,
        max_residents=4,
        max_devices=8,
        status="Active",
        currency_region="IN",
    )
    sub_mu = Subscription(
        id="sub-munich",
        household_id="hh-munich",
        plan_id="pro",
        plan_name="EPO Home Pro",
        price_inr=699,
        price_eur=19,
        max_residents=4,
        max_devices=8,
        status="Active",
        currency_region="EU",
    )
    db.add_all([sub_tv, sub_mu])
    db.flush()

    payments = [
        Payment(
            id="INV-2026-1031",
            household_id="hh-trivandrum",
            subscription_id="sub-trivandrum",
            billing_date="Oct 01, 2026",
            plan_name="EPO Home Pro (Monthly)",
            amount_inr=699,
            amount_eur=19,
            status="Paid",
            payment_method="UPI AutoPay / Visa •••• 4821",
        ),
        Payment(
            id="INV-2026-0901",
            household_id="hh-trivandrum",
            subscription_id="sub-trivandrum",
            billing_date="Sep 01, 2026",
            plan_name="EPO Home Pro (Monthly)",
            amount_inr=699,
            amount_eur=19,
            status="Paid",
            payment_method="UPI AutoPay / Visa •••• 4821",
        ),
        Payment(
            id="INV-2026-0801",
            household_id="hh-trivandrum",
            subscription_id="sub-trivandrum",
            billing_date="Aug 01, 2026",
            plan_name="EPO Home Pro (Monthly)",
            amount_inr=699,
            amount_eur=19,
            status="Paid",
            payment_method="UPI AutoPay / Visa •••• 4821",
        ),
        Payment(
            id="INV-2026-0701",
            household_id="hh-trivandrum",
            subscription_id="sub-trivandrum",
            billing_date="Jul 01, 2026",
            plan_name="EPO Essential (Monthly)",
            amount_inr=399,
            amount_eur=9,
            status="Paid",
            payment_method="Visa •••• 4821",
        ),
    ]
    db.add_all(payments)

    # 14. Consent Records (EU GDPR & India DPDP Act 2023)
    consents = [
        ConsentRecord(
            id="consent-tv-1",
            household_id="hh-trivandrum",
            user_id="usr-anantha",
            resident_id="res-grandma",
            regulation="INDIA_DPDP_2023_AND_EU_GDPR",
            point_cloud_only_mode=True,
            gdpr_dpdp_consent=True,
            anonymize_analytics=True,
            retention_days=90,
        ),
    ]
    db.add_all(consents)

    # 15. Initial Audit Log
    audit = AuditLog(
        id="aud-init-001",
        household_id="hh-trivandrum",
        actor_user_id="usr-anantha",
        actor_email="anantha.p@epo-health.in",
        action="FALL_EVENT_ACKNOWLEDGED",
        resource_type="fall_event",
        resource_id="FALL-10293",
        ip_address="103.42.118.14",
        metadata_json=json.dumps({"confidence": 94, "room": "Bedroom 1"}),
        encrypted_payload=encrypt_sensitive_data("Grandma assisted at 14:33:05 by Anantha Padmanabhan"),
    )
    db.add(audit)

    db.commit()
