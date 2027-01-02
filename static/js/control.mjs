// Only small, versioned control frames belong on this reliable, ordered channel.
export const LABEL = "flickshare-control-v1";
const LIMIT = 1024;
const OFFER_LIMIT = 12288;
export const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const encoder = new TextEncoder();

export function messageId() {
    // getRandomValues also works on a trusted development LAN served over HTTP.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return [...bytes].map((byte, i) =>
        ([4, 6, 8, 10].includes(i) ? "-" : "") + byte.toString(16).padStart(2, "0")
    ).join("");
}

export function exact(value, keys) {
    return !!value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

const replies = new Map([["HELLO_ACK", "HELLO"], ["PONG", "PING"], ["TEST_MESSAGE_ACK", "TEST_MESSAGE"]]);
const commands = new Set(["HELLO", "PING", "TEST_MESSAGE", "DISCONNECT_NOTICE", "PROTOCOL_ERROR", "TRANSFER"]);

function byteLimit(frame) {
    return frame?.type === "TRANSFER" && frame.payload?.op === "OFFER" ? OFFER_LIMIT : LIMIT;
}

export function parseFrame(raw, pair, generation) {
    if (typeof raw !== "string" || raw.length > OFFER_LIMIT) return null;
    let f;
    try { f = JSON.parse(raw); } catch { return null; }
    if (encoder.encode(raw).length > byteLimit(f)) return null;
    if (!exact(f, ["v", "id", "type", "replyTo", "payload"]) || f.v !== 1 ||
        typeof f.id !== "string" || !idPattern.test(f.id)) return null;
    if (replies.has(f.type)) {
        if (typeof f.replyTo !== "string" || !idPattern.test(f.replyTo)) return null;
    } else if (!commands.has(f.type) || f.replyTo !== null) return null;
    const p = f.payload;
    if (f.type === "HELLO" || f.type === "HELLO_ACK") {
        if (!exact(p, ["session", "generation", "from", "to", "role"]) ||
            p.session !== pair.id || p.generation !== generation || p.from !== pair.peer.id ||
            p.to !== pair.me.id || p.role !== pair.peer.role || p.role === pair.me.role) return null;
    } else if (f.type === "TRANSFER") {
        if (!p || typeof p.op !== "string" || Array.isArray(p)) return null;
    } else if (f.type === "TEST_MESSAGE") {
        if (!exact(p, ["text"]) || typeof p.text !== "string" || !p.text.trim() ||
            p.text.length > 120 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(p.text)) return null;
    } else if (!exact(p, [])) return null;
    return f;
}

export class Control {
    constructor(channel, pair, generation, events, now = () => performance.now()) {
        this.channel = channel;
        this.pair = pair;
        this.generation = generation;
        this.events = events;
        this.now = now;
        this.seen = new Set();
        this.pending = new Map();
        this.ready = false;
        this.closed = false;
        this.missed = 0;
        this.windowStart = now();
        this.received = 0;
        this.context = { session: pair.id, generation, from: pair.me.id, to: pair.peer.id, role: pair.me.role };
    }

    send(type, payload = {}, replyTo = null) {
        if (this.closed || this.channel.readyState !== "open" || this.channel.bufferedAmount > 16384) return false;
        const frame = { v: 1, id: messageId(), type, replyTo, payload };
        const raw = JSON.stringify(frame);
        if (encoder.encode(raw).length > byteLimit(frame)) return false;
        if (["HELLO", "PING", "TEST_MESSAGE"].includes(type)) {
            this.pending.set(type, { id: frame.id, start: this.now() });
        }
        try { this.channel.send(raw); } catch {
            this.pending.delete(type);
            return false;
        }
        return true;
    }

    start() {
        if (!this.send("HELLO", this.context)) this.events.failure();
    }

    test(text) {
        if (!this.ready || this.pending.has("TEST_MESSAGE")) return false;
        return this.send("TEST_MESSAGE", { text });
    }

    // Called once per second. Only one outstanding ping and one test are retained.
    tick() {
        if (this.closed || !this.ready) return;
        const now = this.now();
        const test = this.pending.get("TEST_MESSAGE");
        if (test && now - test.start >= 8000) {
            this.pending.delete("TEST_MESSAGE");
            this.events.noAck();
        }
        if (now - this.lastPing < 5000) return;
        if (this.pending.has("PING")) {
            this.missed++;
            if (this.missed >= 3) return this.events.failure();
            this.events.degraded();
        }
        this.lastPing = now;
        if (!this.send("PING")) this.events.failure();
    }

    receive(raw) {
        if (this.closed) return;
        if (this.now() - this.windowStart >= 10000) {
            this.windowStart = this.now();
            this.received = 0;
        }
        if (++this.received > 80) return this.events.failure();
        const frame = parseFrame(raw, this.pair, this.generation);
        if (!frame) {
            this.send("PROTOCOL_ERROR");
            return this.events.failure();
        }
        const { id, type, payload, replyTo } = frame;
        if (this.seen.has(id)) return;
        this.seen.add(id);
        if (this.seen.size > 128) this.seen.delete(this.seen.values().next().value);
        if (type === "DISCONNECT_NOTICE") return this.events.notice();
        if (type === "PROTOCOL_ERROR") return this.events.failure();
        let elapsed;
        if (replies.has(type)) {
            const request = replies.get(type);
            const pending = this.pending.get(request);
            if (!pending || pending.id !== replyTo) return;
            elapsed = this.now() - pending.start;
            this.pending.delete(request);
        }
        if (type === "HELLO" || type === "HELLO_ACK") {
            if (type === "HELLO") {
                this.greeted = true;
                if (!this.send("HELLO_ACK", this.context, id)) return this.events.failure();
            } else {
                this.acknowledged = true;
            }
            if (!this.ready && this.greeted && this.acknowledged) {
                this.ready = true;
                this.lastPing = -Infinity;
                this.events.verified();
                this.tick();
            }
            return;
        }
        if (!this.ready) return this.events.failure();
        if (type === "TRANSFER") {
            this.events.transfer(payload);
        } else if (type === "PING") {
            if (!this.send("PONG", {}, id)) this.events.failure();
        } else if (type === "PONG") {
            this.missed = 0;
            this.events.pong(elapsed);
        } else if (type === "TEST_MESSAGE") {
            this.events.received(payload.text);
            if (!this.send("TEST_MESSAGE_ACK", {}, id)) this.events.failure();
        } else if (type === "TEST_MESSAGE_ACK") this.events.ack(elapsed);
    }

    close() {
        this.closed = true;
        this.ready = false;
        this.pending.clear();
        this.seen.clear();
    }
}
