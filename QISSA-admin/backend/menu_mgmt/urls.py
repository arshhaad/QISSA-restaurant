"""URL routes for menu_mgmt."""

from rest_framework.routers import DefaultRouter

from menu_mgmt.views import CategoryViewSet, FoodItemViewSet

router = DefaultRouter()
router.register("categories", CategoryViewSet, basename="admin-category")
router.register("items", FoodItemViewSet, basename="admin-food-item")

urlpatterns = router.urls
