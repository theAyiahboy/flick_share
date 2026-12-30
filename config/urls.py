from django.conf import settings
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path('api/pairing/<uuid:session_id>/signaling/', include('signaling.urls')),
    path('api/pairing/', include('pairing.urls')),
    path('', include('core.urls')),
]

# The phone trial serves consumer pages only. Keep admin on the local server.
if not settings.PAIRING_LAN_HOST:
    urlpatterns.append(path('admin/', admin.site.urls))
