"""Typed outputs for the eight MCP tools."""
from typing import Generic, TypeVar
from pydantic import BaseModel

class Dish(BaseModel):
    id: str
    name: str
    price: int
    veg_type: str
    spice_level: int
    allergens: list[str]
    restaurant_id: str
    restaurant: str
    rating: float
    eta: int | None = None
    jain_friendly: bool | None = None
    dish_rating: float | None = None

class Restaurant(BaseModel):
    id: str
    name: str
    rating: float
    dishes: list[Dish]
    cuisine: str | None = None
    city: str | None = None
    price_band: int | None = None
    open_hours: str | None = None

class Search(BaseModel):
    restaurants: list[Restaurant]

class Menu(BaseModel):
    dishes: list[Dish]

class Item(BaseModel):
    id: str
    name: str
    quantity: int
    price: int

class Cart(BaseModel):
    items: list[Item]
    total: int
    budget: float | None
    eta: int | None

class Preview(Cart):
    confirmation_id: str
    needs_second_confirmation: bool

class Order(BaseModel):
    order_id: str
    status: str
    total: int
    items: list[Item]

T = TypeVar("T")
class Result(BaseModel, Generic[T]):
    ok: bool
    data: T | None = None
    code: str | None = None
    message: str | None = None
    alternatives: list[Dish] = []

OUTPUT = {
    "search_restaurants": Search,
    "get_menu": Menu,
    "add_to_cart": Cart,
    "view_cart": Cart,
    "preview_order": Preview,
    "place_order": Order,
    "track_order": Order,
    "cancel_order": Order,
}
