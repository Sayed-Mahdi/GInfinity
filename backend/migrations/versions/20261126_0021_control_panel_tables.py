"""Admin control-panel tables used by backend/control_ops_api.py and control_request_metrics.py.

These tables were queried by the control panel but never created by a migration, so
the panel failed on any database built with `alembic upgrade head`. Columns, keys and
allowed values are taken from the SQL and request models in those modules.
Text columns are TEXT, not VARCHAR: control_ops_api compares a bound status parameter
with both a column and a literal, which PostgreSQL rejects for VARCHAR columns.
Lengths are enforced by the API request models.

A database where these tables were created by hand keeps its existing tables: each
one is only created when it is missing.

Revision ID: 20261126_0021
Revises: 20261126_0020
"""
from alembic import op
import sqlalchemy as sa

revision = "20261126_0021"
down_revision = "20261126_0020"
branch_labels = None
depends_on = None

NOW = sa.func.now()


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN (" + ", ".join(f"'{v}'" for v in values) + ")"


def _user(name: str, *, nullable: bool = True, cascade: bool = False) -> sa.Column:
    return sa.Column(name, sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE" if cascade else "SET NULL"),
                     nullable=nullable)


def upgrade():
    existing = set(sa.inspect(op.get_bind()).get_table_names())

    if "control_staff_roles" not in existing:
        op.create_table("control_staff_roles",
            _user("user_id", nullable=False, cascade=True),
            sa.Column("role", sa.Text, nullable=False),
            _user("granted_by"),
            sa.Column("granted_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
            sa.PrimaryKeyConstraint("user_id", "role", name="pk_control_staff_roles"),
            sa.CheckConstraint(_in("role", ("admin", "developer", "support", "analyst")), name="control_staff_roles_role_check"))

    if "control_audit_events" not in existing:
        op.create_table("control_audit_events",
            sa.Column("id", sa.Integer, primary_key=True),
            _user("actor_id"),
            sa.Column("actor_clerk_id", sa.Text),
            sa.Column("action", sa.Text, nullable=False),
            sa.Column("target_type", sa.Text, nullable=False),
            sa.Column("target_id", sa.Text, nullable=False),
            sa.Column("summary", sa.Text, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False))

    if "control_support_cases" not in existing:
        op.create_table("control_support_cases",
            sa.Column("id", sa.Integer, primary_key=True),
            _user("user_id"),
            sa.Column("subject", sa.Text, nullable=False),
            sa.Column("description", sa.Text, nullable=False),
            sa.Column("priority", sa.Text, nullable=False, server_default="normal"),
            sa.Column("status", sa.Text, nullable=False, server_default="open"),
            _user("created_by"),
            _user("updated_by"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
            sa.CheckConstraint(_in("priority", ("low", "normal", "high", "urgent")), name="control_support_cases_priority_check"),
            sa.CheckConstraint(_in("status", ("open", "in_progress", "waiting", "resolved")), name="control_support_cases_status_check"))
        op.create_index("ix_control_support_cases_status_updated", "control_support_cases", ["status", "updated_at"])
        op.create_index("ix_control_support_cases_user_id", "control_support_cases", ["user_id"])

    if "control_support_notes" not in existing:
        op.create_table("control_support_notes",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("case_id", sa.Integer, sa.ForeignKey("control_support_cases.id", ondelete="CASCADE"), nullable=False),
            _user("author_id"),
            sa.Column("body", sa.Text, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False))
        op.create_index("ix_control_support_notes_case_id", "control_support_notes", ["case_id"])

    if "control_incidents" not in existing:
        op.create_table("control_incidents",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("title", sa.Text, nullable=False),
            sa.Column("summary", sa.Text, nullable=False),
            sa.Column("severity", sa.Text, nullable=False),
            sa.Column("status", sa.Text, nullable=False, server_default="investigating"),
            _user("created_by"),
            _user("updated_by"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=NOW, nullable=False),
            sa.Column("resolved_at", sa.DateTime(timezone=True)),
            sa.CheckConstraint(_in("severity", ("sev1", "sev2", "sev3", "sev4")), name="control_incidents_severity_check"),
            sa.CheckConstraint(_in("status", ("investigating", "identified", "monitoring", "resolved")), name="control_incidents_status_check"))

    if "control_http_metrics" not in existing:
        # One row per minute bucket, route family, method and status class (see control_request_metrics.py).
        op.create_table("control_http_metrics",
            sa.Column("bucket", sa.DateTime(timezone=True), nullable=False),
            sa.Column("route_group", sa.Text, nullable=False),
            sa.Column("method", sa.Text, nullable=False),
            sa.Column("status_class", sa.Text, nullable=False),
            sa.Column("requests", sa.BigInteger, nullable=False, server_default="0"),
            sa.Column("total_duration_ms", sa.Numeric(18, 2), nullable=False, server_default="0"),
            sa.Column("max_duration_ms", sa.Numeric(12, 2), nullable=False, server_default="0"),
            sa.PrimaryKeyConstraint("bucket", "route_group", "method", "status_class", name="pk_control_http_metrics"))
        op.create_index("ix_control_http_metrics_bucket", "control_http_metrics", ["bucket"])


def downgrade():
    raise RuntimeError("Control-panel audit and support history must be preserved. Restore a verified database backup instead.")
