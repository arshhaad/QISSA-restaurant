"""URL routes for delivery_mgmt."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from delivery_mgmt.views import (
    DeliveryAgentViewSet,
    agent_wallet_transaction,
    assign_order_to_agent,
    list_delivery_reviews,
)

router = DefaultRouter()
router.register("agents", DeliveryAgentViewSet, basename="admin-delivery-agent")

urlpatterns = [
    path("agents/<int:agent_id>/wallet/", agent_wallet_transaction),
    path("reviews/", list_delivery_reviews),
    path("orders/<int:order_id>/assign/", assign_order_to_agent),
    path("", include(router.urls)),
]
