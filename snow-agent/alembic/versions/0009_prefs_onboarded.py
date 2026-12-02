"""User preferences: onboarded_at

Revision ID: 0009
Revises: 0008
"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "user_prefs", sa.Column("onboarded_at", sa.DateTime(timezone=True), nullable=True)
    )
    # Anyone who already saved preferences has effectively onboarded.
    op.execute("UPDATE user_prefs SET onboarded_at = created_at WHERE onboarded_at IS NULL")


def downgrade() -> None:
    op.drop_column("user_prefs", "onboarded_at")
