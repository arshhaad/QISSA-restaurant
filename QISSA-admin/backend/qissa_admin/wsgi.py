"""WSGI config for qissa_admin project."""

import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "qissa_admin.settings")
application = get_wsgi_application()
