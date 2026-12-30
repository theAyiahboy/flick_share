"""Validate only the data-channel subset. Browser SDP parsing remains authoritative."""

import json
import re
from uuid import UUID

from django.core.exceptions import RequestDataTooBig

from .models import Kind

MAX_BODY = 40 * 1024
MAX_SDP = 32 * 1024


def require(condition):
    if not condition:
        raise ValueError


def fields(value, names):
    require(isinstance(value, dict) and value.keys() == set(names))


def unique_object(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs))
    return result


def validate_sdp(sdp):
    require(isinstance(sdp, str) and 0 < len(sdp.encode()) <= MAX_SDP)
    lines = sdp.replace("\r\n", "\n").rstrip("\n").split("\n")
    require(lines[0] == "v=0" and 8 <= len(lines) <= 256)
    require(all(re.fullmatch(r"[a-z]=[ -~]{0,2048}", line) for line in lines))
    media = [line for line in lines if line.startswith("m=")]
    require(len(media) == 1 and re.fullmatch(
        r"m=application \d{1,5} (?:UDP/|TCP/)?DTLS/SCTP (?:webrtc-datachannel|\d+)", media[0]
    ))
    for prefix in ("o=", "s=", "t=", "a=ice-ufrag:", "a=ice-pwd:", "a=setup:"):
        require(any(line.startswith(prefix) and len(line) > len(prefix) for line in lines))
    require(any(re.fullmatch(r"a=fingerprint:sha-256 (?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", line)
                for line in lines))
    require(any(re.fullmatch(r"a=sctp-(?:port:\d+|map:\d+ webrtc-datachannel(?: \d+)?)", line)
                for line in lines))
    for line in lines:
        if line.startswith("a=candidate:"):
            validate_candidate(line[2:])


def validate_candidate(value):
    require(isinstance(value, str) and len(value) <= 1024)
    match = re.fullmatch(
        r"candidate:[a-zA-Z0-9+/_.-]{1,64} [12] (?:udp|tcp) \d{1,10} "
        r"[a-zA-Z0-9_.:%-]{1,255} (\d{1,5}) typ (?:host|srflx|prflx|relay)"
        r"(?: [!-~]+ [!-~]+)*", value, re.IGNORECASE | re.ASCII,
    )
    require(match and 0 < int(match[1]) <= 65535)


def parse(request, action):
    require(request.content_type == "application/json")
    if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_BODY or len(request.body) > MAX_BODY:
        raise RequestDataTooBig
    data = json.loads(request.body.decode("utf-8"), object_pairs_hook=unique_object)
    keys = {"sync": {"after"}, "restart": set(), "publish": {"message_id", "type", "payload"}}
    fields(data, keys[action] | {"generation"})
    generation = data["generation"]
    require(type(generation) is int and int(action != "sync") <= generation <= 2147483647)
    if action == "sync":
        require(type(data["after"]) is int and 0 <= data["after"] <= 2147483647)
        require(generation or not data["after"])
    if action != "publish":
        return data
    require(isinstance(data["message_id"], str) and len(data["message_id"]) == 36)
    data["message_id"] = UUID(data["message_id"])
    kind, payload = data["type"], data["payload"]
    require(kind in Kind.values)
    if kind in (Kind.OFFER, Kind.ANSWER):
        fields(payload, {"sdp"})
        validate_sdp(payload["sdp"])
    elif kind == Kind.ICE:
        fields(payload, {"candidate", "sdpMid", "sdpMLineIndex"})
        validate_candidate(payload["candidate"])
        mid, index = payload["sdpMid"], payload["sdpMLineIndex"]
        require(mid is None or isinstance(mid, str) and re.fullmatch(r"[!-~]{1,64}", mid))
        require(index is None or type(index) is int and index == 0)
        require(mid is not None or index is not None)
    else:
        fields(payload, set())
    return data
