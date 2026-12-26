"""Add otp_codes table for hashed single-use OTP login and signup."""
from alembic import op
import sqlalchemy as sa

revision = "0002_otp_codes"
down_revision = "0001_initial"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.create_table(
        "otp_codes",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column("code_hash", sa.String(128), nullable=False),
        sa.Column("salt", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.Float(), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.Float(), nullable=False),
    )

def downgrade() -> None:
    op.drop_table("otp_codes")
