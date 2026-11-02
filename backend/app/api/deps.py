import json
import uuid
from typing import Callable
from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from backend.app.core.security import auth_adapter, encrypt_sensitive_data
from backend.app.db.session import get_db
from backend.app.models.entities import AuditLog, HouseholdMember, User

bearer_scheme = HTTPBearer(auto_error=False)

ROLE_HIERARCHY: dict[str, int] = {
    "family_viewer": 10,
    "secondary_caregiver": 20,
    "primary_caregiver": 30,
    "household_owner": 40,
    "epo_admin": 100,
}


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = auth_adapter.verify_token(credentials.credentials, expected_use="access")
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication token: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user_id = payload.get("sub")
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user no longer active",
        )
    return user


def get_current_token_payload(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    try:
        return auth_adapter.verify_token(credentials.credentials, expected_use="access")
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc


def require_roles(*allowed_roles: str) -> Callable:
    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.platform_role == "epo_admin":
            return current_user
        if current_user.platform_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current_user.platform_role}' is not authorized. Required: {list(allowed_roles)}",
            )
        return current_user

    return _role_checker


def verify_household_access(
    db: Session,
    user: User,
    household_id: str,
    minimum_role: str = "family_viewer",
) -> HouseholdMember | None:
    """
    Enforces strict Household-Level Tenant Isolation and RBAC hierarchy.
    Raises 403 Forbidden if the user does not belong to `household_id` or lacks `minimum_role`.
    """
    if user.platform_role == "epo_admin":
        return None

    membership = (
        db.query(HouseholdMember)
        .filter(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == user.id,
        )
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Tenant Isolation Violation: User '{user.email}' has no access to household '{household_id}'",
        )

    user_rank = max(
        ROLE_HIERARCHY.get(membership.role, 0),
        ROLE_HIERARCHY.get(user.platform_role, 0),
    )
    required_rank = ROLE_HIERARCHY.get(minimum_role, 10)
    if user_rank < required_rank:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Insufficient household permissions. Role '{membership.role}' < required '{minimum_role}'",
        )
    return membership


def record_audit_log(
    db: Session,
    actor_user: User | None,
    action: str,
    resource_type: str,
    resource_id: str,
    household_id: str | None = None,
    metadata: dict | None = None,
    sensitive_note: str = "",
    ip_address: str = "127.0.0.1",
) -> AuditLog:
    entry = AuditLog(
        id=f"aud-{uuid.uuid4().hex[:10]}",
        household_id=household_id,
        actor_user_id=actor_user.id if actor_user else None,
        actor_email=actor_user.email if actor_user else "system@epo-care.io",
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        ip_address=ip_address,
        metadata_json=json.dumps(metadata or {}),
        encrypted_payload=encrypt_sensitive_data(sensitive_note) if sensitive_note else "",
    )
    db.add(entry)
    db.commit()
    return entry
