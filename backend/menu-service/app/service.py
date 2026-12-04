"""Business logic layer for menu categories, dishes, and customer reviews."""

import json

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app import cache
from app.models import Category, Dish, DishReview
from app.schemas import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    DishCreate,
    DishOut,
    DishReviewCreate,
    DishReviewOut,
    DishUpdate,
)


def _get_dish_or_404(dish_id: int, db: Session) -> Dish:
    dish = db.get(Dish, dish_id)
    if dish is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dish not found.")
    return dish


def _get_category_or_404(category_id: int, db: Session) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    return category


def _normalize_images(images: list[str] | None, image_url: str | None) -> tuple[str, str]:
    """Normalize up to 3 non-empty image URLs into primary image_url and JSON list."""
    if images is not None:
        cleaned = [x.strip() for x in images if x and x.strip()][:3]
        primary = cleaned[0] if cleaned else ""
        return primary, json.dumps(cleaned)

    clean_url = (image_url or "").strip()
    cleaned = [clean_url] if clean_url else []
    return clean_url, json.dumps(cleaned)


def list_categories(veg: bool | None, db: Session) -> list[CategoryOut]:
    """List all menu categories with their dishes and review summaries."""
    cache_key = f"menu:categories:{'all' if veg is None else str(veg).lower()}"
    cached = cache.get_cached_json(cache_key)
    if cached is not None:
        return [CategoryOut.model_validate(item) for item in cached]

    categories = (
        db.query(Category)
        .options(selectinload(Category.dishes).selectinload(Dish.reviews))
        .order_by(Category.id)
        .all()
    )
    if veg is None:
        result = [CategoryOut.model_validate(cat) for cat in categories]
    else:
        result = [
            CategoryOut(
                id=cat.id,
                name=cat.name,
                description=cat.description,
                image_url=cat.image_url,
                images=cat.images,
                dishes=[DishOut.model_validate(d) for d in cat.dishes if d.is_veg is veg],
            )
            for cat in categories
        ]

    cache.set_cached_json(cache_key, [item.model_dump(mode="json") for item in result])
    return result


def create_category(payload: CategoryCreate, db: Session) -> CategoryOut:
    """Create a new menu category."""
    name = payload.name.strip()
    if db.query(Category).filter(Category.name.ilike(name)).first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Category '{name}' already exists.",
        )

    primary_url, images_json = _normalize_images(
        payload.images if payload.images else None,
        payload.image_url,
    )
    category = Category(
        name=name,
        description=(payload.description or "").strip(),
        image_url=primary_url,
        images_json=images_json,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    cache.invalidate_menu_cache()
    return CategoryOut.model_validate(category)


def update_category(category_id: int, payload: CategoryUpdate, db: Session) -> CategoryOut:
    """Update a menu category's name, description, or images (max 3)."""
    category = _get_category_or_404(category_id, db)
    if payload.name is not None:
        clean_name = payload.name.strip()
        existing = (
            db.query(Category)
            .filter(Category.name.ilike(clean_name), Category.id != category_id)
            .first()
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Category '{clean_name}' already exists.",
            )
        category.name = clean_name
    if payload.description is not None:
        category.description = payload.description.strip()
    if payload.images is not None or payload.image_url is not None:
        primary_url, images_json = _normalize_images(payload.images, payload.image_url)
        category.image_url = primary_url
        category.images_json = images_json

    db.commit()
    db.refresh(category)
    cache.invalidate_menu_cache()
    return CategoryOut.model_validate(category)


def delete_category(category_id: int, db: Session) -> None:
    """Delete a category and its dishes."""
    category = _get_category_or_404(category_id, db)
    db.delete(category)
    db.commit()
    cache.invalidate_menu_cache()


def list_dishes(category_id: int | None, veg: bool | None, db: Session) -> list[DishOut]:
    """List dishes, optionally filtered by category or veg/non-veg."""
    cache_key = f"menu:dishes:{category_id if category_id is not None else 'all'}:{'all' if veg is None else str(veg).lower()}"
    cached = cache.get_cached_json(cache_key)
    if cached is not None:
        return [DishOut.model_validate(item) for item in cached]

    query = db.query(Dish).options(selectinload(Dish.reviews))
    if category_id is not None:
        query = query.filter(Dish.category_id == category_id)
    if veg is not None:
        query = query.filter(Dish.is_veg.is_(veg))
    result = [DishOut.model_validate(d) for d in query.order_by(Dish.id).all()]
    cache.set_cached_json(cache_key, [item.model_dump(mode="json") for item in result])
    return result


def create_dish(payload: DishCreate, db: Session) -> DishOut:
    """Create a dish under an existing category."""
    _get_category_or_404(payload.category_id, db)
    primary_url, images_json = _normalize_images(
        payload.images if payload.images else None,
        payload.image_url,
    )

    dish = Dish(
        name=payload.name.strip(),
        description=(payload.description or "").strip(),
        is_veg=payload.is_veg,
        image_url=primary_url,
        images_json=images_json,
        category_id=payload.category_id,
    )
    db.add(dish)
    db.commit()
    db.refresh(dish)
    cache.invalidate_menu_cache()
    return DishOut.model_validate(dish)


def update_dish(dish_id: int, payload: DishUpdate, db: Session) -> DishOut:
    """Update a dish's name, category, description, images (max 3), or veg/non-veg flag."""
    dish = _get_dish_or_404(dish_id, db)

    if payload.category_id is not None:
        _get_category_or_404(payload.category_id, db)
        dish.category_id = payload.category_id
    if payload.name is not None:
        dish.name = payload.name.strip()
    if payload.description is not None:
        dish.description = payload.description.strip()
    if payload.is_veg is not None:
        dish.is_veg = payload.is_veg
    if payload.images is not None or payload.image_url is not None:
        primary_url, images_json = _normalize_images(payload.images, payload.image_url)
        dish.image_url = primary_url
        dish.images_json = images_json

    db.commit()
    db.refresh(dish)
    cache.invalidate_menu_cache()
    return DishOut.model_validate(dish)


def delete_dish(dish_id: int, db: Session) -> None:
    """Delete a dish."""
    dish = _get_dish_or_404(dish_id, db)
    db.delete(dish)
    db.commit()
    cache.invalidate_menu_cache()


def list_dish_reviews(dish_id: int, db: Session) -> list[DishReviewOut]:
    """List customer reviews for a specific dish, newest first."""
    _get_dish_or_404(dish_id, db)
    reviews = (
        db.query(DishReview)
        .filter(DishReview.dish_id == dish_id)
        .order_by(DishReview.id.desc())
        .all()
    )
    return [DishReviewOut.model_validate(r) for r in reviews]


def create_dish_review(dish_id: int, payload: DishReviewCreate, db: Session) -> DishReviewOut:
    """Save a customer rating and review for a dish."""
    _get_dish_or_404(dish_id, db)
    review = DishReview(
        dish_id=dish_id,
        customer_phone=payload.customer_phone.strip(),
        customer_name=payload.customer_name.strip(),
        rating=payload.rating,
        comment=payload.comment.strip(),
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    cache.invalidate_menu_cache()
    return DishReviewOut.model_validate(review)
