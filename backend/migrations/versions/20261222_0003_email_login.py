"""email becomes the login identifier; phone numbers are dropped

Revision ID: 0003_email_login
Revises: 0002_photos
"""
import sqlalchemy as sa
from alembic import op

revision = "0003_email_login"
down_revision = "0002_photos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Rows created before this migration may have no email; give them an unusable placeholder
    # so the NOT NULL + UNIQUE constraints can hold. Admins must replace these before the draw.
    op.execute("UPDATE users SET email = lower(email) WHERE email IS NOT NULL")
    op.execute("UPDATE users SET email = 'member' || id || '@placeholder.invalid' WHERE email IS NULL")
    op.drop_index("ix_users_phone_number", table_name="users")
    with op.batch_alter_table("users") as b:
        b.drop_column("phone_number")
        b.alter_column("email", existing_type=sa.String(255), type_=sa.String(254), nullable=False)
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.execute("DELETE FROM otp_verifications")
    op.drop_index("ix_otp_verifications_phone_number", table_name="otp_verifications")
    with op.batch_alter_table("otp_verifications") as b:
        b.alter_column("phone_number", new_column_name="email", existing_type=sa.String(20), type_=sa.String(254))
    op.create_index("ix_otp_verifications_email", "otp_verifications", ["email"])


def downgrade() -> None:
    raise NotImplementedError("Phone numbers were dropped; restore from backup to go back.")
