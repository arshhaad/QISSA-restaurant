"""ORM models for menu categories and food items."""

from django.db import models


class Category(models.Model):
    """Restaurant menu category."""

    name = models.CharField(max_length=100, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        verbose_name_plural = "Categories"

    def __str__(self) -> str:
        return self.name


class FoodItem(models.Model):
    """Individual food item managed by the restaurant owner."""

    name = models.CharField(max_length=120)
    category = models.ForeignKey(Category, related_name="items", on_delete=models.CASCADE)
    is_veg = models.BooleanField(default=False)
    price = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    is_available = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.name} ({self.category.name})"
