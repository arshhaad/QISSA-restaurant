"""ORM models for customer orders."""

from django.db import models


class CustomerOrder(models.Model):
    """Order placed by a customer, managed by the restaurant owner."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PREPARING = "PREPARING", "Preparing"
        READY = "READY", "Ready"
        ON_THE_WAY = "ON_THE_WAY", "On The Way"
        DELIVERED = "DELIVERED", "Delivered"
        CANCELLED = "CANCELLED", "Cancelled"

    order_number = models.CharField(max_length=20, unique=True)
    customer_name = models.CharField(max_length=120)
    customer_phone = models.CharField(max_length=15)
    items_summary = models.TextField()
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.order_number} ({self.status})"
