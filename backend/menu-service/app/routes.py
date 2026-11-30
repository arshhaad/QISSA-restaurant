"""API routes for menu categories, dishes, and customer reviews."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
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

router = APIRouter(prefix="/menu", tags=["menu"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(
    veg: bool | None = Query(default=None, description="Filter dishes by veg (true) or non-veg (false)"),
    db: Session = Depends(get_db),
) -> list[CategoryOut]:
    """List all menu categories with their dishes."""
    return service.list_categories(veg, db)


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryCreate, db: Session = Depends(get_db)) -> CategoryOut:
    """Create a new menu category."""
    return service.create_category(payload, db)


@router.patch("/categories/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
) -> CategoryOut:
    """Update a menu category's name or image."""
    return service.update_category(category_id, payload, db)


@router.get("/dishes", response_model=list[DishOut])
def list_dishes(
    category_id: int | None = Query(default=None),
    veg: bool | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[DishOut]:
    """List dishes, optionally filtered by category or veg/non-veg."""
    return service.list_dishes(category_id, veg, db)


@router.post("/dishes", response_model=DishOut, status_code=status.HTTP_201_CREATED)
def create_dish(payload: DishCreate, db: Session = Depends(get_db)) -> DishOut:
    """Create a dish under an existing category."""
    return service.create_dish(payload, db)


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a category and its dishes."""
    service.delete_category(category_id, db)


@router.patch("/dishes/{dish_id}", response_model=DishOut)
def update_dish(dish_id: int, payload: DishUpdate, db: Session = Depends(get_db)) -> DishOut:
    """Update a dish's name, category, or veg/non-veg flag."""
    return service.update_dish(dish_id, payload, db)


@router.delete("/dishes/{dish_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_dish(dish_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a dish."""
    service.delete_dish(dish_id, db)


@router.get("/dishes/{dish_id}/reviews", response_model=list[DishReviewOut])
def list_dish_reviews(dish_id: int, db: Session = Depends(get_db)) -> list[DishReviewOut]:
    """List customer reviews for a specific dish, newest first."""
    return service.list_dish_reviews(dish_id, db)


@router.post("/dishes/{dish_id}/reviews", response_model=DishReviewOut, status_code=status.HTTP_201_CREATED)
def create_dish_review(
    dish_id: int,
    payload: DishReviewCreate,
    db: Session = Depends(get_db),
) -> DishReviewOut:
    """Save a customer rating and review for a dish."""
    return service.create_dish_review(dish_id, payload, db)
