"""Trip plans: per-user plan_number and forked_from_id

Revision ID: 0008
Revises: 0007
"""
from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("trip_plans", sa.Column("plan_number", sa.Integer(), nullable=True))
    op.add_column(
        "trip_plans",
        sa.Column("forked_from_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_trip_plans_forked_from", "trip_plans", "trip_plans", ["forked_from_id"], ["id"]
    )
    # Number existing plans per user in creation order.
    op.execute(
        """
        UPDATE trip_plans t SET plan_number = n.rn
        FROM (
            SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at, id) AS rn
            FROM trip_plans
        ) n
        WHERE t.id = n.id
        """
    )
    op.create_index(
        "uq_trip_plans_user_number", "trip_plans", ["user_id", "plan_number"], unique=True
    )


def downgrade() -> None:
    op.drop_index("uq_trip_plans_user_number", table_name="trip_plans")
    op.drop_constraint("fk_trip_plans_forked_from", "trip_plans", type_="foreignkey")
    op.drop_column("trip_plans", "forked_from_id")
    op.drop_column("trip_plans", "plan_number")
