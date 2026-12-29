from django.contrib import admin
from django.db.models import Count

from .models import PairingSession, SessionParticipant


class ReadOnlyAdmin(admin.ModelAdmin):
    actions = None
    show_facets = admin.ShowFacets.NEVER

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def get_queryset(self, request):
        return super().get_queryset(request).only(*self.fields)

    def lookup_allowed(self, lookup, value, request):
        return lookup.split("__")[0] in self.fields and super().lookup_allowed(lookup, value, request)


@admin.register(PairingSession)
class PairingSessionAdmin(ReadOnlyAdmin):
    fields = ("id", "status", "created_at", "invitation_expires_at", "expires_at",
              "paired_at", "closed_at", "updated_at")
    list_display = ("id", "status", "created_at", "expires_at", "paired_at", "closed_at", "participant_count")
    list_filter = ("status",)
    ordering = ("-created_at",)

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(total=Count("participants"))

    @admin.display(description="Participants")
    def participant_count(self, obj):
        return obj.total


@admin.register(SessionParticipant)
class ParticipantAdmin(ReadOnlyAdmin):
    fields = ("id", "session", "role", "status", "device_type", "joined_at",
              "last_seen_at", "disconnected_at")
    list_display = ("session", "role", "status", "device_type", "joined_at", "disconnected_at")
    list_select_related = ("session",)
    list_filter = ("role", "status")
    ordering = ("-joined_at",)
