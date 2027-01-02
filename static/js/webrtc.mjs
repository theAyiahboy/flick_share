import { Control, LABEL } from "./control.mjs";
import { Negotiation, connectionPath } from "./negotiation.mjs";
import { FILE_LABEL, limits } from "./file-wire.mjs";

export const LEASE = 20000;
const ATTEMPT = 20000;
const RETRIES = [1000, 3000];

export function phase(cycle) {
    const { pc, channel, control } = cycle;
    if (cycle.problem || pc?.connectionState === "disconnected" || pc?.iceConnectionState === "disconnected") {
        return "DEGRADED";
    }
    if (!pc) return cycle.restart ? "RECONNECTING" : "PAIRED";
    const connected = pc.connectionState ? pc.connectionState === "connected"
        : ["connected", "completed"].includes(pc.iceConnectionState);
    if (channel?.readyState === "open") return connected && control?.ready ? "READY" : "CHANNEL_OPEN";
    return connected || cycle.neg.remote ? "CONNECTING" : "NEGOTIATING";
}

export function validChannel(channel, label = LABEL) {
    return channel.label === label && channel.protocol === label && channel.ordered &&
        channel.maxRetransmits == null && channel.maxPacketLifeTime == null;
}

export class PeerLink {
    constructor(post, render, reconcile, createPeer = null) {
        this.post = post;
        this.render = render;
        this.reconcile = reconcile;
        this.createPeer = createPeer ?? (globalThis.RTCPeerConnection ? config => new RTCPeerConnection(config) : null);
        this.pair = null;
        this.cycle = null;
        this.attempts = 0;
        this.state = "CLOSED";
    }

    authorize(pair) {
        if (pair.status !== "PAIRED" || !pair.peer || pair.me.status !== "ACTIVE" || pair.peer.status !== "ACTIVE") {
            this.close();
            return;
        }
        const fresh = this.pair?.id !== pair.id || this.pair.me.id !== pair.me.id;
        if (fresh) this.close();
        if (!fresh && this.pair.generation > pair.generation) pair.generation = this.pair.generation;
        this.pair = pair;
        this.lease = Date.now() + Math.min(LEASE, Date.parse(pair.expires_at) - Date.parse(pair.server_time));
        clearTimeout(this.leaseTimer);
        this.leaseTimer = setTimeout(() => this.suspend(), Math.max(0, this.lease - Date.now()));
        if (fresh || this.state === "SUSPENDED") {
            this.attempts = 0;
            this.begin(false);
        } else if (this.cycle && pair.generation > this.cycle.generation && !this.cycle.restart) {
            this.begin(false);
        }
    }

    current(c) {
        return this.cycle === c && !!this.pair && Date.now() < this.lease;
    }

    update(c) {
        if (!this.current(c)) return;
        const next = phase(c);
        if (next === "READY" && !c.readyAt) {
            c.readyAt = performance.now();
            c.duration = c.readyAt - c.started;
            clearTimeout(c.timeout);
            if (this.transfer) c.fileTimeout = setTimeout(() => this.fail(c), ATTEMPT);
            this.stats(c);
        }
        this.state = next;
        this.render(next, c, this.attempts);
        if (this.transfer) this.updateFiles(c);
    }

    updateFiles(c) {
        if (this.state !== "READY") {
            if (c.bound) this.fail(c);
            return;
        }
        const sender = this.pair.me.role === "SENDER";
        if (!sender && !c.files) {
            try {
                this.attach(c, c.pc.createDataChannel(FILE_LABEL, { ordered: true, protocol: FILE_LABEL }));
            } catch { this.fail(c, true); }
            return;
        }
        if (c.bound || c.files?.readyState !== "open") return;
        const options = limits(c.pc.sctp);
        if (!options) return this.fail(c, true);
        c.bound = true;
        if (!sender || c.caps) clearTimeout(c.fileTimeout);
        this.transfer.connect({
            ...options, channel: c.files, sender, name: this.pair.peer.name, session: this.pair.id,
            peerId: this.pair.peer.id,
            authorized: () => this.current(c) && phase(c) === "READY",
            latency: () => c.rtt,
            control: payload => c.control.send("TRANSFER", payload),
            fault: () => this.fail(c, true),
        });
        if (c.caps && this.current(c)) this.transfer.receive(c.caps);
        c.caps = null;
    }

    async stats(c) {
        try {
            const report = await c.pc.getStats();
            if (!this.current(c)) return;
            c.path = connectionPath(report);
            this.update(c);
        } catch { /* Optional stats are unavailable in some browsers. */ }
    }

    release() {
        const c = this.cycle;
        this.cycle = null;
        clearTimeout(this.retry);
        if (!c) return;
        this.transfer?.disconnect();
        if (c.files) {
            c.files.onopen = c.files.onmessage = c.files.onclose = c.files.onerror = null;
            c.files.close();
        }
        for (const timer of [c.poll, c.timeout, c.grace, c.httpTimer, c.fileTimeout]) clearTimeout(timer);
        clearInterval(c.tick);
        c.request?.abort();
        c.control?.close();
        if (c.channel) {
            c.channel.onopen = c.channel.onmessage = c.channel.onclose = c.channel.onerror = null;
            c.channel.close();
        }
        c.neg?.close();
    }

    stop(state) {
        this.release();
        this.state = state;
        this.render(state, null, this.attempts);
    }

    close(notify = false) {
        if (notify && this.cycle && this.current(this.cycle)) this.cycle.control?.send("DISCONNECT_NOTICE");
        clearTimeout(this.leaseTimer);
        this.pair = null;
        this.stop("CLOSED");
    }

    suspend() {
        if (!this.pair) return;
        clearTimeout(this.leaseTimer);
        this.stop("SUSPENDED");
    }

    reconnect() {
        if (!this.pair || Date.now() >= this.lease) return this.reconcile();
        this.attempts = 0;
        this.begin(true);
    }

    fail(c, permanent = false) {
        if (!this.current(c)) return;
        if (permanent || this.attempts >= RETRIES.length) return this.stop("FAILED");
        const delay = RETRIES[this.attempts++];
        this.stop("RECONNECTING");
        this.retry = setTimeout(() => this.begin(true), delay);
    }

    begin(restart) {
        if (!this.pair || Date.now() >= this.lease) return this.suspend();
        if (!this.createPeer) return this.stop("UNSUPPORTED");
        this.release();
        const c = {
            restart, generation: this.pair.generation, started: performance.now(), path: "Unknown",
            failures: 0, requests: 0, running: false, problem: false,
        };
        this.cycle = c;
        c.timeout = setTimeout(() => this.fail(c), ATTEMPT);
        this.update(c);
        this.pump(c);
    }

    async signal(c, action, body) {
        const request = new AbortController();
        c.request = request;
        c.requests++;
        const start = performance.now();
        c.httpTimer = setTimeout(() => request.abort(), 4500);
        try {
            const data = await this.post("signaling/" + action, body, request.signal);
            c.httpMs = performance.now() - start;
            return data;
        } catch (err) {
            throw Object.assign(new Error("Signaling unavailable"), {
                signaling: true, status: err.status, code: err.code,
            });
        } finally { clearTimeout(c.httpTimer); }
    }

    schedule(c, delay) {
        if (!this.current(c) || c.running) return;
        clearTimeout(c.poll);
        c.poll = setTimeout(() => this.pump(c), delay);
    }

    async pump(c) {
        if (!this.current(c) || c.running) return;
        c.running = true;
        let delay = null;
        try {
            if (c.restart) {
                const result = await this.signal(c, "restart", { generation: c.generation });
                if (!this.current(c)) return;
                c.generation = this.pair.generation = result.generation;
                c.restart = false;
            }
            // A single serialized queue keeps the original submission ID on transport failures.
            while (c.neg?.outbox.length) {
                await this.signal(c, "publish", c.neg.outbox[0]);
                if (!this.current(c)) return;
                c.neg.outbox.shift();
            }
            if (this.state === "READY") return;
            const data = await this.signal(c, "sync", {
                generation: c.neg ? c.generation : 0, after: c.neg?.cursor || 0,
            });
            if (!this.current(c)) return;
            if (c.neg && data.generation !== c.generation) {
                this.pair.generation = data.generation;
                return this.begin(false);
            }
            c.generation = this.pair.generation = data.generation;
            if (data.expired || data.published) {
                if (c.replaced) return this.fail(c, true);
                c.replaced = true;
                c.restart = true;
                delay = 0;
                return;
            }
            if (!c.neg) {
                this.initialize(c, data.iceServers);
                await c.neg.start();
            }
            for (const message of data.messages) {
                if (!this.current(c)) return;
                await c.neg.apply(data.generation, message);
            }
            if (!this.current(c)) return;
            c.failures = 0;
            delay = data.more || c.neg.outbox.length ? 0 : performance.now() - c.started < 4000 ? 250 : 850;
            this.update(c);
        } catch (err) {
            if (!this.current(c)) return;
            if ([403, 410].includes(err.status)) {
                this.stop("FAILED");
                this.reconcile();
                return;
            }
            if (err.code === "full" || [400, 413, 429].includes(err.status)) return this.fail(c, true);
            if (err.signaling && err.status !== 409 && ++c.failures <= 3) {
                delay = 400 * 2 ** (c.failures - 1);
            } else return this.fail(c);
        } finally {
            c.running = false;
            if (this.current(c) && delay !== null && (this.state !== "READY" || c.neg?.outbox.length)) {
                this.schedule(c, delay);
            }
        }
    }

    initialize(c, iceServers) {
        const pc = this.createPeer({ iceServers, iceCandidatePoolSize: 0 });
        c.pc = pc;
        const change = () => {
            if (!this.current(c)) return;
            const states = [pc.connectionState, pc.iceConnectionState];
            if (states.includes("failed") || states.includes("closed")) return this.fail(c);
            if (states.includes("disconnected")) {
                c.grace ??= setTimeout(() => this.fail(c), 6000);
            } else {
                clearTimeout(c.grace);
                c.grace = null;
            }
            this.update(c);
        };
        c.neg = new Negotiation(pc, this.pair.me.role === "RECEIVER", c.generation, {
            channel: channel => this.attach(c, channel),
            wake: () => this.schedule(c, 0),
            failure: () => this.fail(c), change,
        });
        pc.onconnectionstatechange = pc.oniceconnectionstatechange = change;
        pc.onicegatheringstatechange = pc.onsignalingstatechange = change;
        this.update(c);
    }

    attach(c, channel) {
        if (this.transfer && channel.label === FILE_LABEL) {
            if (!this.current(c) || c.files || !validChannel(channel, FILE_LABEL)) {
                channel.close();
                return this.fail(c, true);
            }
            c.files = channel;
            channel.binaryType = "arraybuffer";
            channel.onopen = () => { if (this.current(c)) this.updateFiles(c); };
            channel.onclose = channel.onerror = () => this.fail(c);
            channel.onmessage = event => {
                if (!this.current(c)) return;
                if (!c.bound) return this.fail(c, true);
                this.transfer.binary(event.data);
            };
            if (channel.readyState === "open") channel.onopen();
            return;
        }
        if (!this.current(c) || c.channel || !validChannel(channel)) {
            channel.close();
            if (!c.channel) this.fail(c);
            return;
        }
        c.channel = channel;
        const open = () => {
            if (!this.current(c) || c.control) return;
            c.control = new Control(channel, this.pair, c.generation, {
                verified: () => this.update(c),
                transfer: payload => {
                    if (!this.current(c)) return;
                    if (c.bound && payload.op === "CAPS") clearTimeout(c.fileTimeout);
                    if (c.bound) this.transfer.receive(payload);
                    else if (payload.op === "CAPS" && !c.caps) c.caps = payload;
                    else this.fail(c, true);
                },
                failure: () => this.fail(c),
                degraded: () => { c.problem = true; this.update(c); },
                notice: () => { this.stop("DISCONNECTED"); this.reconcile(); },
                pong: ms => {
                    c.problem = false;
                    c.rtt = ms;
                    c.lastHeartbeat = new Date();
                    this.update(c);
                    this.stats(c);
                },
                received: text => { c.received = text; c.receivedCount = (c.receivedCount || 0) + 1; this.update(c); },
                ack: ms => { c.testMs = ms; c.testState = "ack"; this.update(c); },
                noAck: () => { c.testState = "timeout"; this.update(c); },
            });
            c.tick = setInterval(() => { if (this.current(c)) c.control.tick(); }, 1000);
            this.update(c);
            c.control.start();
        };
        channel.onmessage = event => {
            if (this.current(c)) c.control?.receive(event.data);
        };
        channel.onopen = open;
        channel.onerror = channel.onclose = () => this.fail(c);
        if (channel.readyState === "open") open();
    }

    test() {
        const c = this.cycle;
        if (this.state !== "READY" || !c || !this.current(c)) return;
        if (c.control.test("Connection test")) {
            c.testState = "sending";
            this.update(c);
        }
    }
}
