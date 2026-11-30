"""URL routes for orders_mgmt."""

from rest_framework.routers import DefaultRouter

from orders_mgmt.views import CustomerOrderViewSet

router = DefaultRouter()
router.register("", CustomerOrderViewSet, basename="admin-order")

urlpatterns = router.urls
