"""DRF views for customer management (synced with user-service) and live sales reports."""

from collections import defaultdict
from datetime import datetime
import os

import httpx
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import api_view
from rest_framework.response import Response

ORDER_SERVICE_URL = f"{os.environ.get('ORDER_SERVICE_URL', 'http://127.0.0.1:8004').rstrip('/')}/orders"
USER_SERVICE_URL = f"{os.environ.get('USER_SERVICE_URL', 'http://127.0.0.1:8002').rstrip('/')}/users"


def _format_customer(u: dict) -> dict:
    return {
        "id": u["id"],
        "name": u.get("name") or "Customer",
        "phone_number": u["phone_number"],
        "is_active": u["is_active"],
        "notes": u.get("notes") or u.get("default_address") or "",
        "joined_at": u["created_at"],
    }


class CustomerViewSet(viewsets.ViewSet):
    """Manage customers synced live with user-service."""

    def list(self, request):
        try:
            res = httpx.get(USER_SERVICE_URL, timeout=5.0)
            res.raise_for_status()
            return Response([_format_customer(u) for u in res.json()])
        except httpx.HTTPError as exc:
            return Response(
                {"detail": f"User service unavailable: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

    def create(self, request):
        try:
            res = httpx.post(
                USER_SERVICE_URL,
                json={
                    "name": request.data.get("name", ""),
                    "phone_number": request.data.get("phone_number", ""),
                    "notes": request.data.get("notes", ""),
                },
                timeout=5.0,
            )
            if res.status_code >= 400:
                return Response(res.json(), status=res.status_code)
            return Response(_format_customer(res.json()), status=res.status_code)
        except httpx.HTTPError as exc:
            return Response(
                {"detail": f"User service unavailable: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

    def partial_update(self, request, pk=None):
        payload = {}
        if "is_active" in request.data:
            payload["is_active"] = bool(request.data["is_active"])
        if "name" in request.data:
            payload["name"] = request.data["name"]
        if "notes" in request.data:
            payload["notes"] = request.data["notes"]
        try:
            res = httpx.patch(f"{USER_SERVICE_URL}/{pk}", json=payload, timeout=5.0)
            if res.status_code >= 400:
                return Response(res.json(), status=res.status_code)
            return Response(_format_customer(res.json()))
        except httpx.HTTPError as exc:
            return Response(
                {"detail": f"User service unavailable: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

    def destroy(self, request, pk=None):
        try:
            res = httpx.delete(f"{USER_SERVICE_URL}/{pk}", timeout=5.0)
            return Response(status=res.status_code)
        except httpx.HTTPError as exc:
            return Response(
                {"detail": f"User service unavailable: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )


@api_view(["GET"])
def sales_report(request):
    """Compute live sales summary from order-service and user-service."""
    try:
        res = httpx.get(ORDER_SERVICE_URL, timeout=5.0)
        res.raise_for_status()
        orders = res.json()
    except httpx.HTTPError:
        orders = []

    try:
        users_res = httpx.get(USER_SERVICE_URL, timeout=5.0)
        users_res.raise_for_status()
        total_customers = len(users_res.json())
    except httpx.HTTPError:
        total_customers = 0

    today = timezone.localdate()
    active_orders = [o for o in orders if o["status"] != "CANCELLED"]
    total_revenue = round(sum(float(o["total_amount"]) for o in active_orders), 2)
    total_orders = len(active_orders)

    today_orders = []
    for o in active_orders:
        try:
            dt = datetime.fromisoformat(o["created_at"].replace("Z", "+00:00"))
            if timezone.localtime(dt).date() == today:
                today_orders.append(o)
        except (ValueError, TypeError):
            pass

    today_revenue = round(sum(float(o["total_amount"]) for o in today_orders), 2)
    avg_order_value = round(total_revenue / total_orders, 2) if total_orders else 0.0

    grouped: dict[str, dict] = defaultdict(lambda: {"count": 0, "revenue": 0.0})
    for o in orders:
        st = o["status"]
        grouped[st]["count"] += 1
        grouped[st]["revenue"] += float(o["total_amount"])

    return Response(
        {
            "total_revenue": total_revenue,
            "total_orders": total_orders,
            "today_orders_count": len(today_orders),
            "today_revenue": today_revenue,
            "average_order_value": avg_order_value,
            "total_customers": total_customers,
            "status_breakdown": [
                {
                    "status": st,
                    "count": vals["count"],
                    "revenue": round(vals["revenue"], 2),
                }
                for st, vals in sorted(grouped.items())
            ],
        }
    )
