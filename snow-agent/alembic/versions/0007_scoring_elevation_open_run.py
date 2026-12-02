"""Scoring M1: elevation, open_run_status, season windows, score_version, source_health

Revision ID: 0007
Revises: 0006
"""
from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0007"
down_revision: Union[str, None] = "0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. resorts: mid_altitude_m, village_altitude_m, season_open, season_close
    op.add_column("resorts", sa.Column("mid_altitude_m", sa.Integer(), nullable=True))
    op.add_column("resorts", sa.Column("village_altitude_m", sa.Integer(), nullable=True))
    op.add_column("resorts", sa.Column("season_open", sa.String(10), nullable=True))
    op.add_column("resorts", sa.Column("season_close", sa.String(10), nullable=True))

    # 2. snow_scores: score_version, elevation_used_m, open_run_status, flags
    op.add_column("snow_scores", sa.Column("score_version", sa.String(20), nullable=True))
    op.add_column("snow_scores", sa.Column("elevation_used_m", sa.Integer(), nullable=True))
    op.add_column("snow_scores", sa.Column("open_run_status", sa.String(20), nullable=True))
    op.add_column("snow_scores", sa.Column("flags", postgresql.JSONB(), nullable=True))

    # 3. weekly_runs: source_health
    op.add_column("weekly_runs", sa.Column("source_health", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("weekly_runs", "source_health")
    op.drop_column("snow_scores", "flags")
    op.drop_column("snow_scores", "open_run_status")
    op.drop_column("snow_scores", "elevation_used_m")
    op.drop_column("snow_scores", "score_version")
    op.drop_column("resorts", "season_close")
    op.drop_column("resorts", "season_open")
    op.drop_column("resorts", "village_altitude_m")
    op.drop_column("resorts", "mid_altitude_m")
