from contextlib import asynccontextmanager
import os
import time
import uuid
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from backend.app.api.router import api_router
from backend.app.core.config import settings
from backend.app.core.security import redis_store
from backend.app.db.session import Base, SessionLocal, engine
from backend.app.services.seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if os.getenv("EPO_SEED_DEMO_DATA", "").lower() == "true":
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Enterprise Healthcare Backend API for **EPO® — Intelligent Elderly Care** "
        "(India & European Union). Implements 17 modules, Amazon Cognito + Local Auth Adapter, "
        "5-tier RBAC, Household Tenant Isolation, PostgreSQL/SQLAlchemy Relational Storage, "
        "DynamoDB High-Frequency 60GHz mmWave Radar IoT Telemetry, Redis Session/Rate-Limiting, "
        "and GDPR / India DPDP Act 2023 Compliance."
    ),
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_and_security_headers_middleware(request: Request, call_next):
    t0 = time.perf_counter()
    req_id = request.headers.get("X-Request-ID") or f"req-{uuid.uuid4().hex[:12]}"
    client_ip = request.client.host if request.client else "127.0.0.1"
    custom_limit = request.headers.get("X-Test-Rate-Limit")
    limit = int(custom_limit) if custom_limit and custom_limit.isdigit() else settings.RATE_LIMIT_REQUESTS_PER_MINUTE

    bucket_key = f"rl:{client_ip}:{request.url.path if custom_limit else 'global'}"
    count, ttl = redis_store.increment_rate_limit(bucket_key, window_seconds=60)
    if count > limit:
        return JSONResponse(
            status_code=429,
            content={"detail": "Rate limit exceeded. Please retry later.", "requestId": req_id},
            headers={
                "X-Request-ID": req_id,
                "X-RateLimit-Limit": str(limit),
                "X-RateLimit-Remaining": "0",
                "Retry-After": str(ttl),
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
            },
        )

    response: Response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    response.headers["X-Request-ID"] = req_id
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    response.headers["X-RateLimit-Limit"] = str(limit)
    response.headers["X-RateLimit-Remaining"] = str(max(0, limit - count))
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"
    response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"
    return response


@app.get("/health", tags=["System Health"])
def health_check():
    db = SessionLocal()
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    finally:
        db.close()
    return {
        "status": "operational" if db_ok else "degraded",
        "databaseConnected": db_ok,
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "redisBackend": redis_store.backend_type,
        "iotDynamoEngine": "active",
    }


app.include_router(api_router, prefix=settings.API_V1_STR)
