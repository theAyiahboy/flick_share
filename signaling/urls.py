from django.urls import path

from . import views

app_name = "signaling"
urlpatterns = [
    path(f"{name}/", views.endpoint, {"action": name}, name=name)
    for name in ("sync", "publish", "restart")
]
