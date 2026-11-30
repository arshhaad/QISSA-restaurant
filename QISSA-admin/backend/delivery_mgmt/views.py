"""DRF views syncing QISSA Admin with delivery-service and order-service."""

import os

import httpx
from rest_framework import status, viewsets
from rest_framework.decorators import api_view
from rest_framework.response import Response

DELIVERY_SERVICE_URL = (
    f"{os.environ.get('DELIVERY_SERVICE_URL', 'http://127.0.0.1:8008').rstrip('/')}/delivery"
)
ORDER_SERVICE_URL = (
    f"{os.environ.get('ORDER_SERVICE_URL', 'http://127.0.0.1:8004').rstrip('/')}/orders"
)


def _service_error(detail: str):
    return Response({"detail": detail}, status=status.HTTP_502_BAD_GATEWAY)


class DeliveryAgentViewSet(viewsets.ViewSet):
    """Manage delivery agents synced with delivery-service."""

    def list(self, request):
        try:
            res = httpx.get(f"{DELIVERY_SERVICE_URL}/agents", timeout=5.0)
            res.raise_for_status()
            return Response(res.json())
        except httpx.HTTPError as exc:
            return _service_error(f"Delivery service unavailable: {exc}")

    def create(self, request):
        try:
            res = httpx.post(
                f"{DELIVERY_SERVICE_URL}/agents",
                json={
                    "name": request.data.get("name", ""),
                    "phone_number": request.data.get("phone_number", ""),
                    "vehicle_info": request.data.get("vehicle_info", ""),
                    "notes": request.data.get("notes", ""),
                    "commission_per_order": float(request.data.get("commission_per_order") or 40.0),
                },
                timeout=5.0,
            )
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Delivery service unavailable: {exc}")

    def retrieve(self, request, pk=None):
        try:
            res = httpx.get(f"{DELIVERY_SERVICE_URL}/agents/{pk}", timeout=5.0)
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Delivery service unavailable: {exc}")

    def partial_update(self, request, pk=None):
        try:
            res = httpx.patch(
                f"{DELIVERY_SERVICE_URL}/agents/{pk}",
                json=request.data,
                timeout=5.0,
            )
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Delivery service unavailable: {exc}")

    def destroy(self, request, pk=None):
        try:
            res = httpx.delete(f"{DELIVERY_SERVICE_URL}/agents/{pk}", timeout=5.0)
            return Response(status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Delivery service unavailable: {exc}")


@api_view(["POST"])
def agent_wallet_transaction(request, agent_id):
    """Record a wallet adjustment or payout for a delivery agent."""
    try:
        res = httpx.post(
            f"{DELIVERY_SERVICE_URL}/agents/{agent_id}/wallet/transactions",
            json={
                "tx_type": request.data.get("tx_type", "ADJUSTMENT"),
                "amount": float(request.data.get("amount") or 0),
                "description": request.data.get("description", ""),
            },
            timeout=5.0,
        )
        return Response(res.json(), status=res.status_code)
    except httpx.HTTPError as exc:
        return _service_error(f"Delivery service unavailable: {exc}")


@api_view(["GET"])
def list_delivery_reviews(request):
    """List customer reviews for delivery agents."""
    agent_id = request.query_params.get("agent_id")
    params = {"agent_id": agent_id} if agent_id else None
    try:
        res = httpx.get(f"{DELIVERY_SERVICE_URL}/reviews", params=params, timeout=5.0)
        return Response(res.json(), status=res.status_code)
    except httpx.HTTPError as exc:
        return _service_error(f"Delivery service unavailable: {exc}")


@api_view(["POST"])
def assign_order_to_agent(request, order_id):
    """Assign or reassign an order to a delivery agent."""
    agent_id = request.data.get("delivery_agent_id")
    if agent_id in (None, "", "null"):
        payload = {
            "delivery_agent_id": None,
            "delivery_agent_name": "",
            "delivery_agent_phone": "",
        }
    else:
        try:
            agent_res = httpx.get(f"{DELIVERY_SERVICE_URL}/agents/{agent_id}", timeout=5.0)
            if agent_res.status_code >= 400:
                return Response(agent_res.json(), status=agent_res.status_code)
            agent_data = agent_res.json()["agent"]
            if agent_data.get("is_blocked") or not agent_data.get("is_active"):
                return Response(
                    {"detail": "Cannot assign order to a blocked or inactive delivery agent."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            payload = {
                "delivery_agent_id": agent_data["id"],
                "delivery_agent_name": agent_data["name"],
                "delivery_agent_phone": agent_data["phone_number"],
            }
        except httpx.HTTPError as exc:
            return _service_error(f"Delivery service unavailable: {exc}")

    try:
        res = httpx.patch(f"{ORDER_SERVICE_URL}/{order_id}/assign", json=payload, timeout=5.0)
        return Response(res.json(), status=res.status_code)
    except httpx.HTTPError as exc:
        return _service_error(f"Order service unavailable: {exc}")
