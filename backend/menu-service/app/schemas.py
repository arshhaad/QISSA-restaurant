"""Pydantic schemas for menu categories, dishes, and reviews."""

from datetime import datetime

from pydantic import BaseModel, Field


class DishCreate(BaseModel):
    """Payload to create a dish under a category."""

    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    is_veg: bool = False
    image_url: str = ""
    images: list[str] = Field(default_factory=list, max_length=3)
    category_id: int


class DishUpdate(BaseModel):
    """Payload to update an existing dish."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    is_veg: bool | None = None
    image_url: str | None = None
    images: list[str] | None = Field(default=None, max_length=3)
    category_id: int | None = None


class DishOut(BaseModel):
    """Public dish representation."""

    id: int
    name: str
    description: str = ""
    is_veg: bool
    image_url: str = ""
    images: list[str] = []
    category_id: int
    average_rating: float | None = None
    review_count: int = 0

    model_config = {"from_attributes": True}


class CategoryCreate(BaseModel):
    """Payload to create a menu category."""

    name: str = Field(min_length=1, max_length=100)
    description: str = ""
    image_url: str = ""
    images: list[str] = Field(default_factory=list, max_length=3)


class CategoryUpdate(BaseModel):
    """Payload to update a menu category."""

    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = None
    image_url: str | None = None
    images: list[str] | None = Field(default=None, max_length=3)


class CategoryOut(BaseModel):
    """Menu category with its dishes."""

    id: int
    name: str
    description: str = ""
    image_url: str = ""
    images: list[str] = []
    dishes: list[DishOut] = []

    model_config = {"from_attributes": True}


class DishReviewCreate(BaseModel):
    """Payload to submit a rating and review for a dish."""

    customer_phone: str = Field(min_length=10, max_length=15)
    customer_name: str = Field(min_length=1, max_length=120)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=2, max_length=500)


class DishReviewOut(BaseModel):
    """Public representation of a dish review."""

    id: int
    dish_id: int
    customer_phone: str
    customer_name: str
    rating: int
    comment: str
    created_at: datetime

    model_config = {"from_attributes": True}
