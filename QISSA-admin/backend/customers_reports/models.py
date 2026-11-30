"""ORM models for customer management."""

from django.db import models


class Customer(models.Model):
    """Restaurant customer profile managed in CRM."""

    name = models.CharField(max_length=120)
    phone_number = models.CharField(max_length=15, unique=True)
    is_active = models.BooleanField(default=True)
    notes = models.CharField(max_length=240, blank=True, default="")
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-joined_at", "-id"]

    def __str__(self) -> str:
        return f"{self.name} ({self.phone_number})"
