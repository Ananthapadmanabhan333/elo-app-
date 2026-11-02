# EPO — Intelligent Elderly Care Platform

**Live Production Web App (Vercel):** [https://epo-intelligent-elderly-care.vercel.app](https://epo-intelligent-elderly-care.vercel.app)

EPO is a privacy-first, non-intrusive **60GHz mmWave Radar Intelligent Elderly Care** platform engineered for households and assisted-living facilities across **India** and the **European Union**. By combining Texas Instruments **IWRL6432 60GHz FMCW radar** point-cloud sensing with an **ESP32-S3 autonomous edge gateway** and a **PyTorch fall-detection pipeline**, EPO delivers 24/7 posture tracking, high-precision fall detection, and multi-stage caregiver escalation with **zero optical cameras and zero microphones**.

---

## Key Capabilities Across Phases 1–5

### 1. Enterprise Web Application (`src/`)
- **Pre-Login Landing & Authentication Portal (`src/pages/PreLoginPage.tsx`)**:
  - Split-screen healthcare SaaS landing experience with real HD elderly-care & home-nursing video streams, floating live 60GHz radar telemetry HUD badges, dual-region pricing (`🇮🇳 INR` / `🇪🇺 EUR`), and a 3-tab authentication portal (**Sign In**, **New Household Registration**, and **1-Click RBAC Role Demo**).
- **11 Complete Healthcare SaaS Modules**:
  1. **Dashboard (`src/pages/DashboardPage.tsx`)**: Real-time KPIs, AI daily summary, 7-day mobility area charts, room distribution donut charts, recent activity feed, and connected sensor health.
  2. **Live Monitoring (`src/pages/LiveMonitoringPage.tsx`)**: Interactive multi-room floor plan & list view, live posture tracking (`Walking`, `Sitting`, `Standing`, `Lying`, `Inactivity`, `Unconfirmed Fall`), and 8-scenario hardware simulator controls.
  3. **Fall Events (`src/pages/FallEventsPage.tsx`)**: Incident ledger with AI confidence scores, impact velocity ($g$), post-fall immobility timers, timeline audit trail, acknowledgement, resolution, and false-alarm reporting.
  4. **Emergency Centre (`src/pages/EmergencyCentrePage.tsx`)**: Multi-stage caregiver escalation (`Stage 1 -> Stage 2 -> Stage 3`), one-click confirmation, and live response tracking.
  5. **Residents (`src/pages/ResidentsPage.tsx`)**: Clinical profiles, mobility risk scores, vital trends, and emergency contact directories.
  6. **Devices (`src/pages/DevicesPage.tsx`)**: TI IWRL6432 + ESP32-S3 hardware inventory, UART TLV capability validation, MQTT X.509 provisioning, offline edge buffering, and signed SHA-256 OTA firmware updates.
  7. **EPO AI Assistant (`src/pages/AiAssistantPage.tsx`)**: Grounded household telemetry Q&A with explicit source citations (`FALL-...`, `DEV-...`, `RES-...`) and strict non-diagnostic medical guardrails.
  8. **Analytics (`src/pages/AnalyticsPage.tsx`)**: Gait velocity trends, room dwell-time heatmaps, nocturnal restlessness, and PyTorch vs. baseline model evaluation metrics.
  9. **Caregivers (`src/pages/CaregiversPage.tsx`)**: Caregiver roster, RBAC role badges, shift availability, and escalation priority order.
  10. **Subscriptions & Billing (`src/pages/SubscriptionsPage.tsx`)**: Dual-region billing integration for **Razorpay (India — INR)** and **Stripe (European Union — EUR)** with HMAC-SHA256 verified webhooks.
  11. **Settings & Privacy (`src/pages/SettingsPage.tsx`)**: **EU GDPR (Art. 17 & 20)** and **Indian DPDP Act 2023** consent ledger, one-click JSON data portability export, cryptographic right-to-erasure, and security audit logs.

### 2. FastAPI Backend & Relational/NoSQL Persistence (`backend/`)
- **19 REST & WebSocket API Domains** (`backend/app/api/router.py`) + live WebSocket hub (`/api/v1/ws/live/{household_id}`).
- **17 PostgreSQL / SQLAlchemy Relational Tables** (`backend/app/models/entities.py`) managed via Alembic migrations (`backend/alembic/versions/0001_initial_epo_schema.py`), paired with **Amazon DynamoDB** (`backend/app/services/iot_dynamodb.py`) for high-velocity radar telemetry frames.
- **5-Role RBAC & Strict Household Isolation**: `household_owner`, `primary_caregiver`, `secondary_caregiver`, `family_viewer`, and `epo_admin`, protected by Amazon Cognito RS256 JWKS verification + local HS256 adapter, sliding-window rate limiting (`429`), HSTS/CSP headers, and Fernet AES-128-CBC + HMAC-SHA256 PII encryption.

### 3. AI Fall Detection & 60GHz IoT Edge Architecture (`backend/app/services/`)
- **Hardware Abstraction Layer (`iot_hardware_dal.py`)**: Binary UART TLV Type 301 frame parser (`921,600 bps`) for the **TI IWRL6432** radar + **ESP32-S3** gateway, alongside an 8-scenario physics-parameterized simulator (`SimulatedIWRL6432RadarAdapter`) explicitly badged as `SIMULATED_TI_IWRL6432`.
- **PyTorch Fall & Activity Engine (`fall_detection_ml.py`)**: Leakage-free train/val/test preprocessing (`RadarFeaturePreprocessor`) and residual neural classifier (`EPOFallAndActivityNet v2.4.0-pytorch-iwrl6432`) benchmarked against a `LogisticRegression` baseline (`v2.3.1-logreg-baseline`).
- **Autonomous Offline Edge Fall Safety (`mqtt_iot_core.py`)**: If cloud/internet connectivity drops, fall detection executes autonomously on the local ESP32-S3 gateway (`executed_on_edge_fallback=True`), triggers local household alerts, buffers up to 2,000 signed events in flash, and replays them automatically upon reconnection.

### 4. AWS Cloud Infrastructure & Caregiver Mobile App (`infra/`, `mobile/`)
- **Infrastructure as Code**: Complete **Terraform** (`infra/terraform/`) and **AWS CDK TypeScript** (`infra/cdk/epo-cloud-stack.ts`) provisioning AWS IoT Core, Lambda, API Gateway, RDS PostgreSQL, DynamoDB, S3, SQS, EventBridge, SNS, Cognito, KMS, Secrets Manager, CloudWatch, CloudTrail, WAF, and CloudFront with cost-aware `dev`, `staging`, and `prod` configurations.
- **EPO Caregiver Mobile App (`mobile/`)**: React Native + Expo + TypeScript + Expo Router + React Query + Zustand mobile app implementing all **18 caregiver screens**, push notification registration, emergency deep links (`epo-caregiver://emergency/{id}`), resident switching, and offline-friendly event history.

---

## Quick Start (Local Development)

### 1. Frontend Web Application (Vite + React 19 + TypeScript)
```bash
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 2. Backend API Server (Python FastAPI + SQLAlchemy + PyTorch)
```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```
- **Interactive Swagger UI**: `http://127.0.0.1:8000/docs`
- **Health Check**: `http://127.0.0.1:8000/health`

### 3. Run the 21 Automated QA, Security, Performance & Reliability Tests
```bash
.venv\Scripts\python -m pytest backend/tests/ -v
```

### 4. Caregiver Mobile Application (React Native + Expo)
```bash
cd mobile
npm install
npx expo start
```

---

## Demo Credentials (Pre-Seeded RBAC Accounts)

| Role | Email | Password | Region / Scope |
| :--- | :--- | :--- | :--- |
| **Household Owner** | `anantha.p@epo-health.in` | `EPO@Care2026!` | 🇮🇳 Trivandrum Residence (`hh-trivandrum`) |
| **Primary Caregiver** | `priya.menon@munich-care.eu` | `EPO@Care2026!` | 🇪🇺 Munich Senior Care (`hh-munich`) |
| **Secondary Caregiver** | `kavitha.rn@trivandrumhomecare.in` | `EPO@Care2026!` | 🇮🇳 Shift Nurse Responder |
| **Family Viewer** | `dr.meera@kimshealth.org` | `EPO@Care2026!` | 🇮🇳 Read-Only Physician |
| **EPO Platform Admin** | `admin@epo-platform.io` | `EPO@Admin2026!` | 🌐 Multi-Tenant Platform Governance |

---

## Documentation & Regulatory Readiness
- **Full Technical Architecture & Regulatory Dossier**: [`docs/TECHNICAL_READINESS_AND_ARCHITECTURE.md`](docs/TECHNICAL_READINESS_AND_ARCHITECTURE.md)
- **Implementation Status & 5-Category Acceptance Matrix**: [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md)

> **Regulatory Disclaimer:** EPO is an engineering platform. Simulated radar readings are explicitly labeled `SIMULATED_TI_IWRL6432`, and ML metrics reflect held-out synthetic radar benchmark splits (`SYNTHETIC_RADAR_BENCHMARK_V2`). No clinical validation or medical device regulatory clearance (EU MDR / BIS / FCC) is claimed prior to formal clinical trials and Notified Body conformity assessment.
