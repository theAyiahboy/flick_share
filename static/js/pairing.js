import { copyCode, joinData, phoneAddress, pollDelay, remaining, scanInvitation, scheduler } from "./pairing.mjs";
import { installScanner } from "./scanner.mjs";

const byId = id => document.getElementById(id);
const dialog = byId("connect");
const setup = byId("receiver-setup") || byId("sender-setup");
const root = byId("pairing");
const panel = byId("session");
const badge = byId("pair-badge");
const title = byId("session-title");
const detail = byId("pair-details");
const code = byId("code");
const countdown = byId("countdown");
const name = byId("device-name");
const type = byId("device-type");
const api = root.dataset.api.replace(/current\/$/, "");
const csrf = document.querySelector("[name=csrfmiddlewaretoken]").value;
const requests = scheduler();
const labels = { phone: "Smartphone", computer: "Laptop or desktop", tablet: "Tablet", unknown: "Unknown device" };
const controls = ["join", "create", "disconnect", "accept", "reject", "regenerate"].map(byId).filter(Boolean);
let invitation = dialog ? scanInvitation(location, history) : null;
let state = { status: "IDLE" };
let failures = 0;
let noticeTimer, ticker;
let busy = false;
let scanner;

if (!dialog && !phoneAddress(location)) {
    byId("invite-help").hidden = true;
    byId("local-setup").hidden = false;
    byId("create").textContent = "Create local code";
}

function announce(message) {
    clearTimeout(noticeTimer);
    byId("notice").textContent = message;
    noticeTimer = setTimeout(() => { byId("notice").textContent = ""; }, 3600);
}

function error(message = "") {
    const target = dialog?.open ? byId("join-error") : byId("pair-error");
    for (const node of [byId("pair-error"), byId("join-error")].filter(Boolean)) {
        node.hidden = node !== target || !message;
        node.textContent = node.hidden ? "" : message;
    }
}

function setBusy(value) {
    busy = value;
    for (const button of controls) button.disabled = value;
}

function showDevice(id, member) {
    const el = byId(id);
    el.hidden = !member;
    el.querySelector("bdi").textContent = member?.name || "";
    if (!member) return;
    const role = member.role === "RECEIVER" ? "Receiver" : "Sender";
    el.querySelector("p").textContent = (id === "me" ? "You" : role) + " · " + labels[member.type];
    const icon = el.querySelector("use");
    const symbol = { phone: "phone", tablet: "phone", computer: "monitor", unknown: "link" }[member.type];
    icon.setAttribute("href", icon.getAttribute("href").split("#")[0] + "#" + symbol);
}

function clearInvite() {
    byId("invitation").hidden = true;
    byId("qr").removeAttribute("src");
    byId("digits").textContent = "";
}

function startTimer(data) {
    clearInterval(ticker);
    countdown.hidden = !data.id || data.status === "PAIRED";
    if (countdown.hidden) return;
    const deadline = Date.now() + Date.parse(data.expires_at) - Date.parse(data.server_time);
    const update = () => {
        countdown.querySelector("strong").textContent = remaining(deadline, Date.now());
        if (Date.now() >= deadline) {
            clearInterval(ticker);
            clearInvite();
            byId("decision").hidden = true;
        }
    };
    ticker = setInterval(update, 500);
    update();
}

function render(data) {
    const changed = state.status !== data.status || data.id !== state.id;
    const waiting = data.status === "WAITING";
    const pending = data.status === "APPROVAL_PENDING";
    const paired = data.status === "PAIRED";
    const approve = pending && data.me.role === "RECEIVER";
    state = data;
    if (changed) clearInvite();
    if (data.qr) {
        const address = phoneAddress(location, data.local_only);
        byId("invitation").hidden = false;
        byId("qr").hidden = !address;
        if (address) byId("qr").src = data.qr;
        byId("digits").textContent = data.code;
        byId("local-only").hidden = !!address;
        byId("phone-url").hidden = !address;
        byId("phone-url").querySelector("bdi").textContent = address || "";
    }
    setup.hidden = !!data.id;
    panel.hidden = data.status === "IDLE";
    byId("pair-actions").hidden = !data.id || approve;
    byId("decision").hidden = !approve;
    byId("regenerate").hidden = !waiting;
    showDevice("me", data.me);
    showDevice("peer", data.peer);
    startTimer(data);
    if (!changed && !(waiting && byId("invitation").hidden)) return;
    if (data.id) {
        invitation = null;
        if (dialog) {
            code.value = "";
            manualEntry();
            dialog.close();
        }
    }
    badge.className = "status " + (paired ? "good" : data.id ? "waiting" : "warning");
    if (waiting) {
        badge.textContent = "Waiting for a request";
        const local = !phoneAddress(location, data.local_only);
        title.textContent = local ? "This computer only" : "Invite one device";
        if (local) {
            detail.textContent = "Use the code on Send in a separate browser profile.";
        } else if (location.protocol === "http:") {
            detail.textContent = "In Send, tap Scan QR code. Press the shutter and confirm the photo. On iPhone, tap Use Photo. Keep this invitation private.";
        } else {
            detail.textContent = "Scan with the other device’s camera or enter the code on Send. Keep this invitation private.";
        }
        if (!data.qr) detail.textContent = "The previous code is hidden after reload. Regenerate to display a new invitation.";
        if (data.qr) announce("Pairing invitation created.");
    } else if (pending) {
        badge.textContent = "Approval pending";
        title.textContent = approve ? "Pair with this device?" : "Waiting for approval";
        detail.textContent = approve ? "Names are self-reported. Check the sender in person. Rejecting ends this invitation."
            : "Ask the receiver to confirm your device. Keep this page visible.";
        announce(approve ? "Join request received." : "Pairing requested.");
    } else if (paired) {
        badge.textContent = "Devices paired";
        title.textContent = "Transfer connection coming in Phase 4";
        detail.textContent = "No peer-to-peer connection yet. File transfers are unavailable. Keep both pages visible to stay paired.";
        announce("Pairing accepted.");
    } else if (data.message) {
        badge.textContent = data.status === "EXPIRED" ? "Expired" : "Closed";
        title.textContent = data.message;
        detail.textContent = "Use a fresh invitation to pair again.";
        announce(data.message);
    }
    if (!panel.hidden && !dialog?.open && (data.qr || data.status === "APPROVAL_PENDING" ||
            panel.contains(document.activeElement))) {
        title.focus();
    }
}

async function post(action, body, signal) {
    const scoped = !["create", "join", "current"].includes(action);
    const url = api + (scoped ? state.id + "/" : "") + action + "/";
    const response = await fetch(url, {
        method: "POST", credentials: "same-origin", mode: "same-origin", cache: "no-store",
        referrerPolicy: "no-referrer", redirect: "error", signal,
        headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
        body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error.message), { status: response.status, code: data.error.code });
    return data;
}

function refresh() {
    request(state.id ? "status" : "current");
}

function request(action, body = {}) {
    if (document.hidden || busy) return;
    const passive = action === "current" || action === "status";
    if (!passive || action === "current") setBusy(true);
    byId("retry").hidden = true;
    requests.run(signal => post(action, body, signal), data => {
        setBusy(false);
        if (failures || !passive || !dialog?.open) error();
        failures = 0;
        render(data);
        requests.schedule(refresh, pollDelay(data.status, 0));
    }, issue => {
        setBusy(false);
        if ([409, 410].includes(issue.status) || issue.code === "unauthorized") {
            request("current");
            return;
        }
        if (!issue.status || issue.code === "temporary") {
            const delay = pollDelay(state.status, ++failures);
            error(delay ? "Network error. Checking pairing status again…" : "Unable to check pairing. Check your network and retry.");
            if (failures === 1) announce("Network error.");
            byId("retry").hidden = delay !== null;
            if (delay) requests.schedule(() => request("current"), delay);
            return;
        }
        error(issue.message);
        if (passive) byId("retry").hidden = false;
        else requests.schedule(refresh, pollDelay(state.status, 0));
    });
}

function submit() {
    name.value = name.value.trim();
    if (!name.reportValidity()) return;
    const device = { name: name.value, type: type.value };
    if (!dialog) return request("create", device);
    const data = joinData(device, invitation, code.value);
    if (!data) return code.reportValidity();
    request("join", data);
}

function manualEntry() {
    invitation = null;
    scanner?.setReady(false);
    byId("manual-field").hidden = false;
    byId("qr-prompt").hidden = true;
    error();
}

type.value = matchMedia("(pointer: coarse)").matches ? (innerWidth < 700 ? "phone" : "tablet")
    : matchMedia("(pointer: fine)").matches ? "computer" : "unknown";
name.value = { computer: "My computer", phone: "My phone", tablet: "My tablet", unknown: "My device" }[type.value];
(byId("create") || byId("join")).addEventListener("click", submit);
for (const field of [name, code].filter(Boolean)) {
    field.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing) submit();
    });
}
for (const action of ["accept", "reject"]) {
    byId(action).addEventListener("click", () => request(action, { participant_id: state.peer.id }));
}
for (const action of ["disconnect", "regenerate"]) {
    byId(action).addEventListener("click", () => request(action));
}
byId("copy").addEventListener("click", async () => {
    announce(await copyCode(navigator.clipboard, byId("digits").textContent));
});
byId("retry").addEventListener("click", () => {
    failures = 0;
    request("current");
});
if (dialog) {
    scanner = installScanner(dialog, token => {
        invitation = token;
        code.value = "";
        scanner.setReady(true);
        byId("manual-field").hidden = true;
        byId("qr-prompt").hidden = false;
        error();
        byId("join").focus();
    });
    byId("manual").addEventListener("click", () => { manualEntry(); code.focus(); });
    if (invitation !== null) {
        scanner.setReady(!!invitation);
        byId("manual-field").hidden = !!invitation;
        byId("qr-prompt").hidden = !invitation;
        document.querySelector('[data-open="connect"]').click();
        if (!invitation) error("Invalid QR invitation. Enter a code instead.");
    }
}

function pause() {
    requests.cancel();
    clearInterval(ticker);
    setBusy(false);
}
document.addEventListener("visibilitychange", () => document.hidden ? pause() : request("current"));
window.addEventListener("pagehide", () => {
    pause();
    clearInvite();
    if (dialog) {
        manualEntry();
        code.value = "";
    }
});
window.addEventListener("pageshow", event => { if (event.persisted) request("current"); });
request("current");
