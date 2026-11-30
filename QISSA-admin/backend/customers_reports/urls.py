"""URL routes for customers_reports."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from customers_reports.views import CustomerViewSet, sales_report

router = DefaultRouter()
router.register("customers", CustomerViewSet, basename="admin-customer")

urlpatterns = [
    path("", include(router.urls)),
    path("sales-report/", sales_report),
]
