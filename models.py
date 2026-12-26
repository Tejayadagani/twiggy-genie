"""SQLAlchemy 2.x ORM models (compatible with PostgreSQL via psycopg and SQLite)."""
from sqlalchemy import CheckConstraint, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("diet IN ('veg','jain','eggetarian','nonveg')", name="ck_users_diet"),
    )
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    diet: Mapped[str] = mapped_column(String(20), nullable=False)
    allergens: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    city: Mapped[str] = mapped_column(String(64), nullable=False)
    budget: Mapped[float | None] = mapped_column(Float, nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True, default="")


class Token(Base):
    __tablename__ = "tokens"
    hash: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at: Mapped[float | None] = mapped_column(Float, nullable=True)


class Login(Base):
    __tablename__ = "logins"
    email: Mapped[str] = mapped_column(String(255), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    salt: Mapped[str] = mapped_column(String(64), nullable=False)
    hash: Mapped[str] = mapped_column(String(256), nullable=False)


class Cart(Base):
    __tablename__ = "carts"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    diet: Mapped[str | None] = mapped_column(String(20), nullable=True)
    max_total: Mapped[float | None] = mapped_column(Float, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    items: Mapped[list["CartItem"]] = relationship(
        back_populates="cart", cascade="all, delete-orphan", passive_deletes=True
    )


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (CheckConstraint("quantity > 0", name="ck_cart_items_qty_pos"),)
    user_id: Mapped[str] = mapped_column(ForeignKey("carts.user_id", ondelete="CASCADE"), primary_key=True)
    dish_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    cart: Mapped[Cart] = relationship(back_populates="items")


class Confirmation(Base):
    __tablename__ = "confirmations"
    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    view: Mapped[str] = mapped_column(Text, nullable=False)
    expires: Mapped[float] = mapped_column(Float, nullable=False)
    cart_version: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    total: Mapped[int | None] = mapped_column(Integer, nullable=True)
    eta: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created: Mapped[float | None] = mapped_column(Float, nullable=True)
    cancelled: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", passive_deletes=True
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), primary_key=True)
    dish_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price: Mapped[int | None] = mapped_column(Integer, nullable=True)
    order: Mapped[Order] = relationship(back_populates="items")


class SessionEntry(Base):
    __tablename__ = "sessions"
    key: Mapped[str] = mapped_column(String(255), primary_key=True)
    value: Mapped[str | None] = mapped_column(Text, nullable=True)


class OtpCode(Base):
    __tablename__ = "otp_codes"
    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    code_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    salt: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[float] = mapped_column(Float, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[float] = mapped_column(Float, nullable=False)
