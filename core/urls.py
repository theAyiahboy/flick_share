from django.urls import path

from . import views

app_name = "core"

urlpatterns = [
    path("", views.home, name="home"),
    path("send/", views.page, {"template": "core/send.html"}, name="send"),
    path("receive/", views.page, {"template": "core/receive.html"}, name="receive"),
    path("history/", views.page, {"template": "core/history.html"}, name="history"),
    path("settings/", views.page, {"template": "core/settings.html"}, name="settings"),
    path("help/", views.page, {"template": "core/help.html"}, name="help"),
    path("preview/", views.page, {"template": "core/preview.html"}, name="preview"),
]
