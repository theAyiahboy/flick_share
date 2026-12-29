from django.shortcuts import render
from django.views.decorators.http import require_safe


@require_safe
def home(request):
    return render(request, "core/home.html")


@require_safe
def page(request, template):
    # Template names come exclusively from the URL configuration.
    return render(request, template)
