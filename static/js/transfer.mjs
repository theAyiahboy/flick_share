import { messageId } from "./control.mjs";
import { cue, kindOf } from "./flight.mjs";
import { HEADER, MAX_FILES, framePrefix, manifest, matches, unpack, validFiles, validMessage } from "./file-wire.mjs";
import { Assembly, DeliveryWindow, digestBlob, Metrics, transmit } from "./file-data.mjs";

const OFFER_MS = 60000, STALL_MS = 30000, VERIFY_MS = 120000, READY_MS = 120000;
const terminal = {
    COMPLETED: "completed", REJECTED: "rejected", INTERRUPTED: "failed",
    FAILED: "failed", CANCELLED: "cancelled",
};

export class Transfer {
    constructor(limit, render, notify, now = () => performance.now()) {
        this.limit = limit;
        this.render = render;
        this.notify = notify;
        this.now = now;
        this.job = null;
        this.link = null;
        this.retired = new Map();
    }

    get active() { return !!this.job && !Object.hasOwn(terminal, this.job.state); }
    get online() { return !!this.link?.authorized() && this.link.channel.readyState === "open"; }
    get available() { return this.online ? Math.min(this.limit, this.peer?.limit ?? 0) : 0; }

    // A local pairing decision authorizes one receiver channel, never a future peer.
    allowOnce(session, peerId) {
        if (session && peerId) this.permission = { session, peerId };
    }

    connect(link) {
        this.disconnect();
        if (!link.sender && this.permission && this.permission.session === link.session &&
            this.permission.peerId === link.peerId && !this.job?.items.some(item=>item.blob)) {
            this.allowance = { count: MAX_FILES, bytes: this.limit };
        }
        this.permission = null;
        if (this.job?.session !== link.session && !this.job?.items.some(item => item.blob)) this.job = null;
        this.link = link;
        this.retired.clear();
        link.channel.bufferedAmountLowThreshold = link.low;
        if (!link.sender) this.advertise();
        this.render();
    }

    advertise() {
        if (this.allowance) {
            const {count, bytes} = this.allowance;
            if (!this.send({op:"CAPS", frame:this.link.frame, limit:count ? bytes : 0, automatic:count})) this.link.fault();
            return;
        }
        const limit = this.job?.items.some(item => item.blob) ? 0 : this.limit;
        if (!this.send({ op: "CAPS", frame: this.link.frame, limit })) this.link.fault();
    }

    disconnect() {
        this.link = this.peer = null;
        this.allowance = null;
        if (this.active) this.end("INTERRUPTED");
        this.render();
    }

    reset() {
        if (this.active) return;
        this.job = null;
        if (this.allowance) this.allowance = {count:MAX_FILES, bytes:this.limit};
        if (this.online && !this.link.sender) this.advertise();
        this.render();
    }

    send(payload) {
        return this.online && this.link.control(payload);
    }

    signal(op, fields = {}) {
        if (!this.send({ op, id: this.job.id, ...fields })) {
            this.end("INTERRUPTED");
            return false;
        }
        return true;
    }

    event(type) {
        const j = this.job;
        this.notify({ type, id: j.id, index: j.index, total: j.total, confirmed: j.confirmed,
            queued: j.queued, reconstructed: j.reconstructed, verified: j.verified,
            verifyMs: j.verifyMs, frame: j.frame, flight: j.cue?.flight, ...j.stats });
    }

    update(force = false) {
        const j = this.job;
        const now = this.now();
        if (!force && now - j.painted < 150) return;
        j.painted = now;
        if (j.metrics) {
            j.stats = j.metrics.sample(now, j.confirmed, j.total, j.state === "COMPLETED");
            if (this.active) this.event("progress");
        }
        this.render();
    }

    begin(offer, sources, intent = null) {
        const j = this.job = {
            id: offer.id, frame: offer.frame, sources, sender: this.link.sender, name: this.link.name,
            session: this.link.session, intent, automatic: !!(this.allowance || intent),
            items: offer.files.map(meta => ({ ...meta, status: "Pending", bytes: 0 })),
            state: "OFFER_PENDING", index: 0, verified: 0, verifyMs: 0, confirmed: 0, queued: 0,
            read: 0, reconstructed: 0, total: offer.files.reduce((n, f) => n + f.size, 0),
            abort: new AbortController(), deadline: this.now() + (intent ? 5000 : OFFER_MS), painted: -Infinity,
        };
        j.timer = setInterval(() => {
            if (!this.live(j)) return;
            if (j.metrics) this.update();
        }, 500);
        this.update(true);
        this.event("offered");
    }

    offer(sources, intent = null) {
        if (this.active || !this.available || !this.link.sender || sources.length > MAX_FILES) return false;
        if (intent && !(this.peer.automatic >= sources.length)) return false;
        const files = manifest(sources);
        if (!validFiles(files, this.available)) return false;
        const offer = { op: "OFFER", id: messageId(), frame: Math.min(this.link.frame, this.peer.frame), files };
        this.begin(offer, sources.slice(), intent);
        if (!this.send(offer)) this.end("INTERRUPTED");
        return true;
    }

    live(j) {
        if (this.job !== j || !this.active) return false;
        if (!this.online) {
            this.end("INTERRUPTED");
            return false;
        }
        if (this.now() >= j.deadline) {
            this.fail("timeout");
            return false;
        }
        return true;
    }

    decide(accept) {
        const j = this.job;
        if (!j || j.sender || j.state !== "OFFER_PENDING" || !this.live(j)) return;
        if (!this.signal(accept ? "READY" : "REJECT")) return;
        if (accept) this.#ready(j);
        else this.end("REJECTED");
    }

    #ready(j) {
        j.state = "READY_TO_THROW";
        j.deadline = this.now() + READY_MS;
        this.update(true);
        this.event("accepted");
        this.event("ready");
        if (j.sender && j.intent) {
            if (globalThis.document?.hidden) this.cancel();
            else this.launch(j.id, j.intent);
        }
    }

    canLaunch(id) {
        const j = this.job;
        return !!j?.sender && j.id === id && j.state === "READY_TO_THROW" && this.online &&
            this.now() < j.deadline && this.available >= j.total && j.sources?.length === j.items.length &&
            this.link.session === j.session && this.link.sender && this.peer.limit > 0;
    }

    launch(id, intent = {}) {
        if (!this.canLaunch(id)) return false;
        const j = this.job;
        // Consume consent synchronously before any callback or asynchronous work.
        j.state = "LAUNCHING";
        j.sentAt = this.now();
        j.deadline = Math.min(j.deadline, j.sentAt + 5000);
        j.cue = cue(j, intent, this.link.latency?.());
        if (!this.send(j.cue)) {
            this.end("INTERRUPTED");
            return false;
        }
        this.event("departure");
        this.update(true);
        return true;
    }

    #activate(j) {
        j.metrics = new Metrics(j.sentAt ?? this.now());
        j.deadline = this.now() + STALL_MS;
        j.state = "PREPARING";
        this.event("initiated");
        this.next(j);
    }

    #flight(j,p) {
        if (j.cue && p.flight !== j.cue.flight) return;
        if (p.op === "THROW" && !j.sender && j.state === "READY_TO_THROW" && !j.cue) {
            if (p.count !== j.items.length || p.kind !== kindOf(j.items)) return this.invalid();
            j.cue = p;
            j.cueAt = this.now();
            // The receiver must be able to assemble frames before the sender starts.
            if (!this.signal("THROW_ACK", {flight:p.flight})) return;
            this.event("incoming");
            this.#activate(j);
        } else if (p.op === "THROW_ACK" && j.sender && j.cue && j.state === "LAUNCHING") {
            j.elapsed = Math.round(this.now()-j.sentAt);
            // The optional timing cue cannot gate the byte engine.
            this.send({op:"FLIGHT", id:j.id, flight:p.flight, elapsed:j.elapsed});
            this.#activate(j);
        } else if (p.op === "FLIGHT" && !j.sender && j.cue && j.elapsed === undefined) {
            j.elapsed = p.elapsed;
            this.event("arrival");
        }
    }

    next(j) {
        const item = j.items[j.index];
        j.prefix = framePrefix(j.id, item.id);
        j.state = "PREPARING";
        j.seq = 0;
        j.digest = null;
        j.deadline = this.now() + STALL_MS;
        item.status = "Preparing";
        this.update(true);
        if (j.sender) {
            j.delivery = new DeliveryWindow(this.now());
            this.pump(j, item);
        } else j.assembly = new Assembly();
    }

    async pump(j, item) {
        const check = () => {
            if (!this.live(j)) throw new Error("Inactive transfer");
        };
        try {
            const digest = await transmit(j.sources[j.index], j, this.link, check, () => {
                if (j.state === "PREPARING") {
                    j.state = "TRANSFERRING";
                    item.status = "Sending";
                    if (j.queued === Math.min(item.size, j.frame - HEADER)) {
                        this.event("first-sent");
                    }
                }
                j.deadline = this.now() + STALL_MS;
                this.update();
            });
            if (!this.live(j)) return;
            j.digest = digest;
            j.state = "WAIT_VERIFIED";
            item.status = "Awaiting verification";
            if (this.signal("FILE_END", { file: item.id, digest })) this.update(true);
        } catch {
            if (this.live(j)) this.fail("io");
        }
    }

    receive(p) {
        if (!this.online) return;
        if (!validMessage(p)) return this.invalid();
        if (p.op === "CAPS") {
            if (!this.link.sender) return this.invalid();
            this.peer = p;
            this.render();
            return;
        }
        if (this.retired.has(p.id)) return;
        const j = this.job;
        if (p.op === "OFFER" && !this.link.sender) {
            if (this.active && j.id === p.id) return;
            const grant = this.allowance;
            const busy = this.active || (!grant && j?.items.some(item => item.blob));
            if (busy || p.frame > this.link.frame || !validFiles(p.files, grant?.bytes ?? this.limit) ||
                (grant && (!grant.bytes || p.files.length > grant.count))) {
                this.remember(p.id);
                this.send({ op: "ERROR", id: p.id, reason: busy ? "busy" : "limit" });
                return;
            }
            this.begin(p, null);
            if (grant && this.allowance === grant && this.active) {
                if (globalThis.document?.hidden) return this.decide(false);
                grant.count -= p.files.length;
                grant.bytes -= this.job.total;
                this.decide(true);
            }
            return;
        }
        if (!this.active || j.id !== p.id) return this.invalid();
        if (this.now() >= j.deadline) return this.fail("timeout");
        if (p.op === "CANCEL") {
            this.send({ op: "CANCEL_ACK", id: j.id });
            return this.end("CANCELLED");
        }
        if (p.op === "ERROR") return this.end("FAILED", p.reason);
        if (j.state === "OFFER_PENDING" && j.sender) {
            if (p.op === "REJECT") return this.end("REJECTED");
            if (p.op === "READY") return this.#ready(j);
        }
        if (["THROW","THROW_ACK","FLIGHT"].includes(p.op)) return this.#flight(j,p);
        if (j.state === "WAIT_ACK" && p.op === "ACK") return this.end("COMPLETED");
        if (j.state === "WAIT_COMPLETE" && p.op === "COMPLETE") {
            if (this.signal("ACK")) this.end("COMPLETED");
            return;
        }
        const item = j.items[j.index];
        if (!p.file || item.id !== p.file || !j.metrics) return this.invalid();
        if (j.sender && p.op === "PROGRESS" && j.state !== "WAIT_ACK" &&
            p.bytes > item.bytes && p.bytes <= item.size && p.bytes + j.reconstructed <= j.queued) {
            item.bytes = p.bytes;
            j.confirmed = j.reconstructed + item.bytes;
            j.delivery.confirm(item.bytes, this.now());
            j.deadline = this.now() + (item.bytes === item.size ? VERIFY_MS : STALL_MS);
            return this.update();
        }
        if (j.sender && p.op === "VERIFIED" && j.state === "WAIT_VERIFIED") {
            if (p.digest !== j.digest) return this.fail("integrity");
            item.bytes = item.size;
            j.reconstructed += item.size;
            j.confirmed = j.reconstructed;
            return this.verified(j, item);
        }
        if (!j.sender && p.op === "FILE_END" && !j.digest && j.assembly) {
            j.digest = p.digest;
            return this.maybeVerify(j, item);
        }
        this.invalid();
    }

    binary(buffer) {
        if (!this.online) return;
        if (!(buffer instanceof ArrayBuffer) || buffer.byteLength <= HEADER ||
            buffer.byteLength > this.link.frame) return this.invalid();
        const j = this.job, item = j?.items[j.index];
        if (!this.active || j.sender || !j.assembly || !matches(buffer, j.prefix)) {
            // The control cancellation can overtake bytes already buffered on SCTP.
            for (const old of this.retired.values()) {
                if (old && old.remaining >= buffer.byteLength && matches(buffer, old.prefix)) {
                    old.remaining -= buffer.byteLength;
                    return;
                }
            }
            return this.invalid();
        }
        if (this.now() >= j.deadline) return this.fail("timeout");
        const view = unpack(buffer, j.prefix, j.seq, item.bytes, item.size - item.bytes, j.frame);
        if (!view) return this.invalid();
        try { j.assembly.append(view); } catch { return this.fail("io"); }
        j.seq++;
        j.state = "TRANSFERRING";
        item.status = "Receiving";
        item.bytes += view.length;
        j.confirmed += view.length;
        if (j.confirmed === view.length) this.event("first-received");
        const now = this.now();
        j.deadline = now + STALL_MS;
        // Flush even a short burst followed by silence. The sender may be
        // waiting for this exact receipt before it can submit another frame.
        if (item.bytes === item.size) {
            clearTimeout(j.progressTimer);
            j.progressTimer = null;
            if (!this.signal("PROGRESS", { file: item.id, bytes: item.bytes })) return;
        } else if (!j.progressTimer) {
            j.progressTimer = setTimeout(() => {
                j.progressTimer = null;
                if (this.live(j) && j.items[j.index] === item && item.bytes < item.size) {
                    this.signal("PROGRESS", { file: item.id, bytes: item.bytes });
                }
            }, 250);
        }
        this.update();
        this.maybeVerify(j, item);
    }

    async maybeVerify(j, item) {
        // FILE_END and the last bytes use independent ordered channels.
        if (item.bytes !== item.size || !j.digest || !j.assembly) return;
        try {
            const blob = j.assembly.finish();
            j.assembly = null;
            if (blob.size !== item.size) return this.fail("integrity");
            j.reconstructed += blob.size;
            this.event("file-received");
            j.state = "VERIFYING";
            j.deadline = this.now() + VERIFY_MS;
            item.status = "Verifying";
            const start = this.now();
            this.event("verifying");
            this.update(true);
            const digest = await digestBlob(blob, () => {
                if (!this.live(j)) throw new Error("Inactive transfer");
            });
            if (!this.live(j)) return;
            j.verifyMs += this.now() - start;
            if (digest !== j.digest) return this.fail("integrity");
            if (!this.signal("VERIFIED", { file: item.id, digest })) return;
            item.blob = blob;
            this.verified(j, item);
        } catch {
            if (this.live(j)) this.fail("io");
        }
    }

    verified(j, item) {
        item.status = "Verified";
        j.verified++;
        this.event("verified");
        if (j.verified < j.items.length) {
            j.index++;
            return this.next(j);
        }
        j.deadline = this.now() + STALL_MS;
        j.state = j.sender ? "WAIT_ACK" : "WAIT_COMPLETE";
        if (j.sender && !this.signal("COMPLETE")) return;
        this.update(true);
    }

    cancel() {
        if (!this.active || this.job.state === "WAIT_ACK") return;
        this.send({ op: "CANCEL", id: this.job.id });
        this.end("CANCELLED");
    }

    invalid() {
        if (this.active) this.fail("invalid");
        else this.link?.fault();
    }

    fail(reason) {
        this.send({ op: "ERROR", id: this.job.id, reason });
        this.end("FAILED", reason);
    }

    remember(id, late = null) {
        this.retired.set(id, late);
        if (this.retired.size > 64) this.retired.delete(this.retired.keys().next().value);
    }

    end(state, reason) {
        if (!this.active) return;
        const j = this.job;
        clearInterval(j.timer);
        clearTimeout(j.progressTimer);
        j.abort.abort();
        this.remember(j.id, j.assembly ? { prefix: j.prefix, remaining: 8 * 1024 * 1024 } : null);
        j.delivery = j.assembly = j.sources = j.digest = null;
        j.state = state;
        j.reason = reason;
        for (const item of j.items) {
            if (item.status === "Pending") item.status = "Not sent";
            else if (item.status !== "Verified") item.status = state === "FAILED" ? "Failed" : "Stopped";
        }
        this.update(true);
        this.event(terminal[state]);
        if (this.online && !j.sender && (j.verified || this.allowance)) this.advertise();
    }
}
