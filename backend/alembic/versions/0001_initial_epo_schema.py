"""Initial EPO Phase 2 Relational Schema (17 Tables)

Revision ID: 0001_initial_epo_schema
Revises: 
Create Date: 2026-10-31 23:55:00
"""
from typing import Sequence, Union
from alembic import op
from backend.app.db.session import Base
import backend.app.models.entities  # noqa: F401

revision: str = "0001_initial_epo_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
