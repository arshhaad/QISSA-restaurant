"""ORM models for menu categories, dishes, and customer reviews."""

import json
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _parse_images(images_json: str, fallback_url: str) -> list[str]:
    """Decode stored image JSON array (up to 3 items) with fallback to primary image_url."""
    try:
        parsed = json.loads(images_json or "[]")
        if isinstance(parsed, list):
            cleaned = [str(x).strip() for x in parsed if str(x).strip()]
            if cleaned:
                return cleaned[:3]
    except (ValueError, TypeError):
        pass
    clean_fallback = (fallback_url or "").strip()
    return [clean_fallback] if clean_fallback else []


class Category(Base):
    """Menu category (e.g., Mandhi)."""

    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    image_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    images_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)

    dishes: Mapped[list["Dish"]] = relationship(
        back_populates="category",
        cascade="all, delete-orphan",
        order_by="Dish.id",
    )

    @property
    def images(self) -> list[str]:
        """Return up to 3 image URLs/data-URLs for this category."""
        return _parse_images(self.images_json, self.image_url)


class Dish(Base):
    """Individual dish belonging to a category."""

    __tablename__ = "dishes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_veg: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    image_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    images_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"), nullable=False)

    category: Mapped[Category] = relationship(back_populates="dishes")
    reviews: Mapped[list["DishReview"]] = relationship(
        back_populates="dish",
        cascade="all, delete-orphan",
        order_by="DishReview.id.desc()",
    )

    @property
    def images(self) -> list[str]:
        """Return up to 3 image URLs/data-URLs for this dish."""
        return _parse_images(self.images_json, self.image_url)

    @property
    def review_count(self) -> int:
        """Return total number of saved reviews for this dish."""
        return len(self.reviews)

    @property
    def average_rating(self) -> float | None:
        """Return rounded average star rating across reviews, if any exist."""
        if not self.reviews:
            return None
        return round(sum(r.rating for r in self.reviews) / len(self.reviews), 1)


class DishReview(Base):
    """Customer rating and review for a delivered dish."""

    __tablename__ = "dish_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    dish_id: Mapped[int] = mapped_column(ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_phone: Mapped[str] = mapped_column(String(15), nullable=False)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(String(500), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    dish: Mapped[Dish] = relationship(back_populates="reviews")
