"""drop the in-app Santa reveal stage (the Santa reveal now happens live, in person)

Revision ID: 0004_drop_santa_reveal
Revises: 0003_email_login
"""
import sqlalchemy as sa
from alembic import op

revision = "0004_drop_santa_reveal"
down_revision = "0003_email_login"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("events") as batch:
        batch.drop_column("santa_revealed_at")
        batch.drop_column("santa_reveal_enabled")


def downgrade() -> None:
    op.add_column("events", sa.Column("santa_reveal_enabled", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("events", sa.Column("santa_revealed_at", sa.DateTime(timezone=True), nullable=True))
