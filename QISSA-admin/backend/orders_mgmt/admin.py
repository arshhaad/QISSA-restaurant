"""Django admin registration for orders_mgmt."""

from django.contrib import admin

from orders_mgmt.models import CustomerOrder


@admin.register(CustomerOrder)
class CustomerOrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "customer_name", "customer_phone", "total_amount", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("order_number", "customer_name", "customer_phone")
