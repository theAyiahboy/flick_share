from django.conf import settings
from django.shortcuts import render
from django.utils.cache import patch_cache_control
from django.views.decorators.http import require_safe


@require_safe
def home(request):
    return render(request, "core/home.html")


@require_safe
def page(request, template):
    # Template names come exclusively from the URL configuration.
    response = render(request, template, {
        "motion_diagnostics": (settings.DEBUG or bool(settings.PAIRING_LAN_HOST))
        and (template == "core/settings.html" or request.GET.get("diagnostics") == "1"),
    })
    if template in {"core/send.html", "core/receive.html"}:
        patch_cache_control(response, private=True, no_store=True)
    return response
