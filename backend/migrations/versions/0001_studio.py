"""Keep legacy IDs, credentials and raw history. Add isolated studio tables."""

from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision = "0001_studio"
down_revision = None


def upgrade():
    conn = op.get_bind()
    baseline = Path(__file__).resolve().parents[3] / "database" / "schema.sql"
    for statement in baseline.read_text(encoding="utf-8").split(";"):
        if statement.strip():
            conn.exec_driver_sql(statement)
    for table, required in {
        "users": {
            "id",
            "email",
            "password_hash",
            "name",
            "phone",
            "dob",
            "age",
            "height",
            "weight",
        },
        "sessions": {
            "session_id",
            "user_id",
            "exercise_type",
            "started_at",
            "ended_at",
            "total_reps",
            "correct_reps",
            "duration_seconds",
        },
        "rep_events": {"session_id", "rep_number", "is_correct", "peak_angle"},
        "feedback_log": {"session_id"},
    }.items():
        found = {c["name"] for c in sa.inspect(conn).get_columns(table)}
        if not required.issubset(found):
            raise ValueError(f"Unrecognized legacy {table} schema. Original data retained.")
    op.create_table(
        "profiles",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True
        ),
        sa.Column("preferences", sa.Text, nullable=False, server_default="{}"),
        sa.Column("name", sa.String(70)),
    )
    op.create_table(
        "access_tokens",
        sa.Column("digest", sa.String(64), primary_key=True),
        sa.Column(
            "owner", sa.String(36), sa.ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("expires", sa.Integer, nullable=False),
    )
    op.create_table(
        "workouts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "owner", sa.String(36), sa.ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("mode", sa.String(8), nullable=False),
        sa.Column("created", sa.String(40), nullable=False),
        sa.Column("ended", sa.String(40)),
        sa.Column("revision", sa.Integer, nullable=False),
        sa.Column("summary", sa.Text, nullable=False),
        sa.Column("payload", sa.Text, nullable=False),
    )
    op.create_index("by_owner", "workouts", ["owner", "mode", "created"])
    op.create_index("legacy_owner", "sessions", ["user_id", "started_at"])
    op.create_index("legacy_events", "rep_events", ["session_id", "rep_number"])


def downgrade():
    raise RuntimeError(
        "Restore a verified backup to a different path. Automatic downgrade would discard sessions."
    )
