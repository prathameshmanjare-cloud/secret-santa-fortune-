"""childhood photo, gift photo, gift photo deadline, santa reveal stage

Revision ID: 0002_photos
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op

revision = "0002_photos"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("childhood_photo", sa.String(500), nullable=True))
    op.add_column("gift_tracking", sa.Column("gift_photo", sa.String(500), nullable=True))
    op.add_column("gift_tracking", sa.Column("gift_photo_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("events", sa.Column("gift_photo_deadline", sa.DateTime(timezone=True), nullable=True))
    op.add_column("events", sa.Column("santa_reveal_enabled", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("events", sa.Column("santa_revealed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for t, c in [("events", "santa_revealed_at"), ("events", "santa_reveal_enabled"), ("events", "gift_photo_deadline"),
                 ("gift_tracking", "gift_photo_at"), ("gift_tracking", "gift_photo"), ("users", "childhood_photo")]:
        op.drop_column(t, c)
