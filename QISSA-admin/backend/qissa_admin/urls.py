"""URL configuration for QISSA Admin backend."""

from django.contrib import admin
from django.contrib.auth import authenticate
from django.db import connection
from django.urls import include, path
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response

admin.site.site_header = "QISSA Restaurant Admin"
admin.site.site_title = "QISSA Admin"
admin.site.index_title = "Restaurant Management"


@api_view(["POST"])
@permission_classes([AllowAny])
def admin_login(request):
    """Authenticate a Django staff/superuser and return an API token."""
    username = (request.data.get("username") or "").strip()
    password = request.data.get("password") or ""
    user = authenticate(request, username=username, password=password)
    if user is None or not user.is_staff:
        return Response(
            {"detail": "Invalid admin credentials."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    token, _ = Token.objects.get_or_create(user=user)
    return Response(
        {
            "token": token.key,
            "user": {
                "id": user.id,
                "username": user.username,
                "is_superuser": user.is_superuser,
            },
        }
    )


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_me(request):
    """Return the currently authenticated admin user."""
    return Response(
        {
            "id": request.user.id,
            "username": request.user.username,
            "is_superuser": request.user.is_superuser,
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    """Service and database liveness check for QISSA Admin backend."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return Response({"status": "ok", "service": "qissa-admin-backend"})


urlpatterns = [
    path("health/", health_check),
    path("QISSA/", admin.site.urls),
    path("api/admin/login/", admin_login),
    path("api/admin/me/", admin_me),
    path("api/admin/menu/", include("menu_mgmt.urls")),
    path("api/admin/orders/", include("orders_mgmt.urls")),
    path("api/admin/crm/", include("customers_reports.urls")),
    path("api/admin/delivery/", include("delivery_mgmt.urls")),
]
