"""DRF viewset for customer orders synced live with customer order-service."""

import os

import httpx
from rest_framework import status, viewsets
from rest_framework.response import Response

ORDER_SERVICE_URL = f"{os.environ.get('ORDER_SERVICE_URL', 'http://127.0.0.1:8004').rstrip('/')}/orders"


def _format_order(order: dict) -> dict:
    items = order.get("items", [])
    summary = ", ".join(f"{i['quantity']}x {i['dish_name']}" for i in items)
    return {
        "id": order["id"],
        "order_number": order["order_number"],
        "customer_name": order["customer_name"],
        "customer_phone": order["customer_phone"],
        "delivery_address": order.get("delivery_address", ""),
        "items_summary": summary or "—",
        "items": items,
        "total_amount": order["total_amount"],
        "status": order["status"],
        "delivery_agent_id": order.get("delivery_agent_id"),
        "delivery_agent_name": order.get("delivery_agent_name", ""),
        "delivery_agent_phone": order.get("delivery_agent_phone", ""),
        "delivery_earning": order.get("delivery_earning", 0.0),
        "delivered_at": order.get("delivered_at"),
        "cancelled_at": order.get("cancelled_at"),
        "cancelled_by": order.get("cancelled_by", ""),
        "cancellation_reason": order.get("cancellation_reason", ""),
        "created_at": order["created_at"],
    }


class CustomerOrderViewSet(viewsets.ViewSet):
    """View live customer orders and update order status in order-service."""

    def list(self, request):
        try:
            res = httpx.get(ORDER_SERVICE_URL, timeout=5.0)
            res.raise_for_status()
            return Response([_format_order(o) for o in res.json()])
        except httpx.HTTPError as exc:
            return Response(
                {"detail": f"Order service unavailable: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

    def partial_update(self, request, pk=None):
        payload = {"status": request.data.get("status")}
        if "cancelled_by" in request.data:
            payload["cancelled_by"] = request.data.get("cancelled_by") or ""
        if "cancellation_reason" in request.data:
            payload["cancellation_reason"] = request.data.get("cancellation_reason") or ""
        try:
            res = httpx.patch(
                f"{ORDER_SERVICE_URL}/{pk}/status",
                json=payload,
                timeout=5.0,
            )
            if res.status_code >= 400:
                return Response(res.json(), status=res.status_code)
            return Response(_format_order(res.json()))
        except httpx.HTTPError as exc:
            return Response(
                {"detail": f"Order service unavailable: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
