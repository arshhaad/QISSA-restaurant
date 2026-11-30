"""DRF viewsets for menu_mgmt synced live with customer menu-service."""

import os

import httpx
from rest_framework import status, viewsets
from rest_framework.response import Response

MENU_SERVICE_URL = f"{os.environ.get('MENU_SERVICE_URL', 'http://127.0.0.1:8003').rstrip('/')}/menu"


def _service_error(detail: str):
    return Response({"detail": detail}, status=status.HTTP_502_BAD_GATEWAY)


class CategoryViewSet(viewsets.ViewSet):
    """Manage categories synced with menu-service."""

    def list(self, request):
        try:
            res = httpx.get(f"{MENU_SERVICE_URL}/categories", timeout=5.0)
            res.raise_for_status()
            data = [
                {
                    "id": c["id"],
                    "name": c["name"],
                    "description": c.get("description", ""),
                    "image_url": c.get("image_url", ""),
                    "images": c.get("images") or ([c["image_url"]] if c.get("image_url") else []),
                    "item_count": len(c.get("dishes", [])),
                }
                for c in res.json()
            ]
            return Response(data)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")

    def create(self, request):
        try:
            images = request.data.get("images")
            payload = {
                "name": request.data.get("name", ""),
                "description": request.data.get("description", "") or "",
                "image_url": request.data.get("image_url", "") or "",
            }
            if isinstance(images, list):
                payload["images"] = [str(x) for x in images if str(x).strip()][:3]
            res = httpx.post(
                f"{MENU_SERVICE_URL}/categories",
                json=payload,
                timeout=5.0,
            )
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")

    def partial_update(self, request, pk=None):
        payload = {}
        if "name" in request.data:
            payload["name"] = request.data["name"]
        if "description" in request.data:
            payload["description"] = request.data["description"] or ""
        if "images" in request.data and isinstance(request.data["images"], list):
            payload["images"] = [str(x) for x in request.data["images"] if str(x).strip()][:3]
        if "image_url" in request.data:
            payload["image_url"] = request.data["image_url"] or ""
        try:
            res = httpx.patch(f"{MENU_SERVICE_URL}/categories/{pk}", json=payload, timeout=5.0)
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")

    def destroy(self, request, pk=None):
        try:
            res = httpx.delete(f"{MENU_SERVICE_URL}/categories/{pk}", timeout=5.0)
            return Response(status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")


class FoodItemViewSet(viewsets.ViewSet):
    """Manage food items synced with menu-service."""

    def list(self, request):
        try:
            res = httpx.get(f"{MENU_SERVICE_URL}/categories", timeout=5.0)
            res.raise_for_status()
            items = []
            for cat in res.json():
                for dish in cat.get("dishes", []):
                    items.append(
                        {
                            "id": dish["id"],
                            "name": dish["name"],
                            "description": dish.get("description", ""),
                            "category": dish["category_id"],
                            "category_name": cat["name"],
                            "is_veg": dish["is_veg"],
                            "image_url": dish.get("image_url", ""),
                            "images": dish.get("images")
                            or ([dish["image_url"]] if dish.get("image_url") else []),
                            "price": 240,
                            "is_available": True,
                        }
                    )
            return Response(items)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")

    def create(self, request):
        try:
            images = request.data.get("images")
            payload = {
                "name": request.data.get("name", ""),
                "description": request.data.get("description", "") or "",
                "is_veg": bool(request.data.get("is_veg", False)),
                "image_url": request.data.get("image_url", "") or "",
                "category_id": int(request.data.get("category")),
            }
            if isinstance(images, list):
                payload["images"] = [str(x) for x in images if str(x).strip()][:3]
            res = httpx.post(
                f"{MENU_SERVICE_URL}/dishes",
                json=payload,
                timeout=5.0,
            )
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")

    def partial_update(self, request, pk=None):
        payload = {}
        if "name" in request.data:
            payload["name"] = request.data["name"]
        if "description" in request.data:
            payload["description"] = request.data["description"] or ""
        if "is_veg" in request.data:
            payload["is_veg"] = bool(request.data["is_veg"])
        if "images" in request.data and isinstance(request.data["images"], list):
            payload["images"] = [str(x) for x in request.data["images"] if str(x).strip()][:3]
        if "image_url" in request.data:
            payload["image_url"] = request.data["image_url"] or ""
        if "category" in request.data:
            payload["category_id"] = int(request.data["category"])
        try:
            res = httpx.patch(f"{MENU_SERVICE_URL}/dishes/{pk}", json=payload, timeout=5.0)
            return Response(res.json(), status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")

    def destroy(self, request, pk=None):
        try:
            res = httpx.delete(f"{MENU_SERVICE_URL}/dishes/{pk}", timeout=5.0)
            return Response(status=res.status_code)
        except httpx.HTTPError as exc:
            return _service_error(f"Menu service unavailable: {exc}")
