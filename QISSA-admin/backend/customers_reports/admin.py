"""Django admin registration for customers_reports."""

from django.contrib import admin

from customers_reports.models import Customer


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "phone_number", "is_active", "joined_at")
    list_filter = ("is_active",)
    search_fields = ("name", "phone_number")
