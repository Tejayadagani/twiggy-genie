"""Initial Twiggy Genie schema (PostgreSQL + SQLite compatible)."""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("diet", sa.String(20), nullable=False),
        sa.Column("allergens", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("city", sa.String(64), nullable=False),
        sa.Column("budget", sa.Float(), nullable=True),
        sa.Column("address", sa.Text(), nullable=True, server_default=""),
        sa.CheckConstraint("diet IN ('veg','jain','eggetarian','nonveg')", name="ck_users_diet"),
    )
    op.create_table(
        "tokens",
        sa.Column("hash", sa.String(128), primary_key=True),
        sa.Column("user_id", sa.String(64), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expires_at", sa.Float(), nullable=True),
    )
    op.create_index("ix_tokens_user_id", "tokens", ["user_id"])
    op.create_table(
        "logins",
        sa.Column("email", sa.String(255), primary_key=True),
        sa.Column("user_id", sa.String(64), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("salt", sa.String(64), nullable=False),
        sa.Column("hash", sa.String(256), nullable=False),
    )
    op.create_index("ix_logins_user_id", "logins", ["user_id"])
    op.create_table(
        "carts",
        sa.Column("user_id", sa.String(64), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("diet", sa.String(20), nullable=True),
        sa.Column("max_total", sa.Float(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )
    op.create_table(
        "cart_items",
        sa.Column("user_id", sa.String(64), sa.ForeignKey("carts.user_id", ondelete="CASCADE"), primary_key=True),
        sa.Column("dish_id", sa.String(64), primary_key=True),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.CheckConstraint("quantity > 0", name="ck_cart_items_qty_pos"),
    )
    op.create_table(
        "confirmations",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column("user_id", sa.String(64), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("view", sa.Text(), nullable=False),
        sa.Column("expires", sa.Float(), nullable=False),
        sa.Column("cart_version", sa.Integer(), nullable=True),
    )
    op.create_index("ix_confirmations_user_id", "confirmations", ["user_id"])
    op.create_table(
        "orders",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.String(64), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("total", sa.Integer(), nullable=True),
        sa.Column("eta", sa.Integer(), nullable=True),
        sa.Column("created", sa.Float(), nullable=True),
        sa.Column("cancelled", sa.Integer(), nullable=True, server_default="0"),
    )
    op.create_index("ix_orders_user_id", "orders", ["user_id"])
    op.create_table(
        "order_items",
        sa.Column("order_id", sa.String(64), sa.ForeignKey("orders.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("dish_id", sa.String(64), primary_key=True),
        sa.Column("name", sa.String(255), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=True),
        sa.Column("price", sa.Integer(), nullable=True),
    )
    op.create_table(
        "sessions",
        sa.Column("key", sa.String(255), primary_key=True),
        sa.Column("value", sa.Text(), nullable=True),
    )

def downgrade() -> None:
    op.drop_table("sessions")
    op.drop_table("order_items")
    op.drop_index("ix_orders_user_id", table_name="orders")
    op.drop_table("orders")
    op.drop_index("ix_confirmations_user_id", table_name="confirmations")
    op.drop_table("confirmations")
    op.drop_table("cart_items")
    op.drop_table("carts")
    op.drop_index("ix_logins_user_id", table_name="logins")
    op.drop_table("logins")
    op.drop_index("ix_tokens_user_id", table_name="tokens")
    op.drop_table("tokens")
    op.drop_table("users")
