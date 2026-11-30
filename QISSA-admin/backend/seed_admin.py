"""Seed default Django admin user, menu categories/items, orders, and customers."""

import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "qissa_admin.settings")
django.setup()

from django.contrib.auth import get_user_model
from customers_reports.models import Customer
from menu_mgmt.models import Category, FoodItem
from orders_mgmt.models import CustomerOrder

User = get_user_model()
if not User.objects.filter(username="admin").exists():
    User.objects.create_superuser("admin", "admin@qissarestaurant.in", "qissa123")

SEED_MENU = [
    ("Mandhi", [("Chicken Mandhi", False, 240), ("Alfaham Mandhi", False, 270), ("Mutton Mandhi", False, 380)]),
    ("Madghout", [("Chicken Madghout", False, 260), ("Mutton Madghout", False, 390)]),
    ("Alfaham", [("Classic Charcoal Alfaham", False, 230), ("Peri Peri Alfaham", False, 250)]),
    ("Shawai", [("Full Shawai Chicken", False, 420), ("Half Shawai Chicken", False, 220)]),
    ("Broast", [("4 Pc Crispy Broast", False, 280), ("8 Pc Family Broast", False, 520)]),
    ("Juice", [("Fresh Lime Mint Cooler", True, 70), ("Watermelon Fresh Juice", True, 90)]),
    ("Energy Drinks", [("Classic Energy Boost", True, 110), ("Blueberry Ice Fizz", True, 120)]),
]

for cat_name, items in SEED_MENU:
    cat, _ = Category.objects.get_or_create(name=cat_name)
    for item_name, is_veg, price in items:
        FoodItem.objects.get_or_create(
            name=item_name,
            category=cat,
            defaults={"is_veg": is_veg, "price": price, "is_available": True},
        )

if Customer.objects.count() == 0:
    Customer.objects.bulk_create(
        [
            Customer(name="Ameen K.", phone_number="+919876543210", notes="Regular Mandhi customer"),
            Customer(name="Sneha R.", phone_number="+919946150870", notes="Prefers Peri Peri Alfaham"),
            Customer(name="Faisal M.", phone_number="+919123456789", notes="Weekend family orders"),
        ]
    )

if CustomerOrder.objects.count() == 0:
    CustomerOrder.objects.bulk_create(
        [
            CustomerOrder(
                order_number="QIS-1001",
                customer_name="Ameen K.",
                customer_phone="+919876543210",
                items_summary="2x Chicken Mandhi, 1x Fresh Lime Mint Cooler",
                total_amount=550,
                status=CustomerOrder.Status.DELIVERED,
            ),
            CustomerOrder(
                order_number="QIS-1002",
                customer_name="Sneha R.",
                customer_phone="+919946150870",
                items_summary="1x Peri Peri Alfaham, 1x Classic Energy Boost",
                total_amount=360,
                status=CustomerOrder.Status.PREPARING,
            ),
            CustomerOrder(
                order_number="QIS-1003",
                customer_name="Faisal M.",
                customer_phone="+919123456789",
                items_summary="1x Mutton Madghout, 1x 4 Pc Crispy Broast",
                total_amount=670,
                status=CustomerOrder.Status.PENDING,
            ),
        ]
    )

print("QISSA Admin database seeded successfully.")
