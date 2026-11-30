"""Django admin registration for menu_mgmt."""

from django.contrib import admin

from menu_mgmt.models import Category, FoodItem


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "created_at")
    search_fields = ("name",)


@admin.register(FoodItem)
class FoodItemAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "category", "is_veg", "price", "is_available")
    list_filter = ("category", "is_veg", "is_available")
    search_fields = ("name",)
