# EPO — Intelligent Elderly Care Platform

## Web app with epo-care data

The React app uses the same Supabase project, email/password sign-in, and `public.sensor_data` table as epo-care. Use an existing epo-care account or the original New Household tab. Supabase controls sign-up, email confirmation and recovery. A new account joins the same feed subject to existing access policies. The FastAPI demo accounts below are separate from the web login. No service key, SQL migration or local configuration is needed.

With Node.js 22.19 or later, use `npm run dev` for development or `npm run build && npm start` for the built app. Both default to http://localhost:5173 and include the shared household API. Run `npm test` for offline tests. The built server also accepts `HOST` and `PORT` and should be served over HTTPS for remote access.

- Every account requests the same sensor columns without a user or household filter. Supabase row-level security controls the returned rows. Realtime delivers changes and a four-second refresh reconciles snapshots. The app labels simulated devices, prefers physical readings in shared rooms and excludes simulations from incident history.
- This is a **single household**. All signed-in, non-anonymous accounts that can read a sensor row share one contact directory, resident list, household profile, plan preference and incident history on the same app server. Keep the server's private `.household/shared.sqlite` on a persistent disk. There is no per-user partition for these records. The API does not write to Supabase.
- Incident history covers observed events while monitoring is connected. A fall enters Fall Events, and a hub emergency signal opens an alert. Acknowledgement and resolution record responses only. They do not call or message anyone.
- The original five-room floor plan maps bedroom 1, living room, bedroom 2, kitchen and bathroom to sensor IDs 1, 2, 3, 5 and 6. Bedroom 3 (ID 4) and additional devices appear in Devices. Missing measurements use null or zero. Room occupancy does not identify residents. The pre-login video captions are illustrative. Simulator, billing and emergency dispatch controls do not generate live readings, take payments or place calls.
- epo-care's browser-only records are not available from Supabase. The shared server starts empty. A static-only deployment of `dist` (including the original Vercel configuration) has no shared API. It uses Supabase directly and keeps these additional records in that browser, with an on-screen notice.

## Separate FastAPI, mobile and infrastructure projects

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

### 1. Frontend Web Application (Node.js 22.19+, Vite + React 19 + TypeScript)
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

## FastAPI demo credentials (separate from web sign-in)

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
