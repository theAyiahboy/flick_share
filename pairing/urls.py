from django.urls import path

from . import views

app_name = "pairing"

urlpatterns = [
    path(f"{action}/", views.endpoint, {"action": action}, name=action)
    for action in ("create", "join", "current", "nearby")
] + [
    path(f"<uuid:session_id>/{action}/", views.endpoint, {"action": action}, name=action)
    for action in ("status", "accept", "reject", "regenerate", "disconnect")
]
