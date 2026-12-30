import { PeerLink } from "./webrtc.mjs";

const labels = {
    PAIRED: ["Establishing peer connection", "Both devices are approved."],
    NEGOTIATING: ["Negotiating secure connection", "Finding a network path between your devices."],
    CONNECTING: ["Opening communication channel", "Waiting for the encrypted data channel."],
    CHANNEL_OPEN: ["Checking peer handshake", "Confirming the session and device roles."],
    READY: ["Peer connection ready", "Encrypted control channel. Test a round trip in either direction."],
    DEGRADED: ["Connection interrupted", "Waiting briefly for the network to recover."],
    RECONNECTING: ["Reconnecting", "Starting a fresh negotiation."],
    FAILED: ["Connection failed", "Check both devices are online. Some networks need a TURN relay."],
    SUSPENDED: ["Connection interrupted", "Waiting for pairing authorization to be checked again."],
    DISCONNECTED: ["Device disconnected", "Checking the pairing status."],
    UNSUPPORTED: ["WebRTC unavailable", "Use a supported browser on a trusted HTTPS page. Pairing alone cannot open the channel."],
};

const ms = value => Number.isFinite(value) ? value.toFixed(1) + " ms" : "—";

export function connectionView(post, reconcile) {
    const root = document.getElementById("connection");
    const el = name => document.getElementById("link-" + name);
    function write(name, value) {
        const node = el(name);
        const text = String(value ?? "—");
        if (node.textContent !== text) node.textContent = text;
    }
    function render(state, c, retries) {
        root.hidden = state === "CLOSED";
        if (root.hidden) {
            write("incoming", "");
            write("result", "");
            return;
        }
        root.dataset.state = state;
        write("heading", labels[state][0]);
        write("info", labels[state][1]);
        write("channel", c?.channel?.readyState ?? "Closed");
        write("rtt", ms(c?.rtt));
        write("pc", c?.pc?.connectionState);
        write("ice", c?.pc?.iceConnectionState);
        write("gather", c?.pc?.iceGatheringState);
        write("signal", c?.pc?.signalingState);
        write("handshake", c?.control?.ready ? "Verified" : "Pending");
        write("path", c?.path ?? "Unknown");
        write("duration", ms(c?.duration));
        write("heartbeat", c?.lastHeartbeat?.toLocaleTimeString());
        write("retries", retries);
        write("count", c?.requests);
        write("http", ms(c?.httpMs));
        el("test").disabled = state !== "READY" || c?.testState === "sending";
        el("reconnect").hidden = !["FAILED", "DEGRADED", "SUSPENDED", "DISCONNECTED"].includes(state);
        el("result").hidden = !c?.testState;
        write("result", ({
            sending: "Waiting for a reply…",
            ack: "Test acknowledged in " + ms(c?.testMs) + ".",
            timeout: "No acknowledgement received. Try again.",
        })[c?.testState] ?? "");
        el("incoming").hidden = !c?.receivedCount;
        write("incoming", c?.receivedCount ? "Test received (" + c.receivedCount + ") · " + c.received : "");
    }
    const link = new PeerLink(post, render, reconcile);
    el("test").addEventListener("click", () => link.test());
    el("reconnect").addEventListener("click", () => link.reconnect());
    return link;
}
