import { sha256 } from "../vendor/hashes/sha2.js";
import { bytesToHex } from "../vendor/hashes/utils.js";
import { HEADER, packet, waitForDrain } from "./file-wire.mjs";

const BLOCK = 512 * 1024;

// SCTP can keep accepting frames after they leave bufferedAmount. Bound the
// additional lead over confirmed delivery so slow paths can carry control too.
export class DeliveryWindow {
    constructor(start) {
        this.at = start;
        this.received = 0;
        this.allowance = 1024 * 1024;
    }

    confirm(bytes, now) {
        const elapsed = Math.max(250, now - this.at);
        const perSecond = (bytes - this.received) * 1000 / elapsed;
        this.allowance = Math.min(6 * 1024 * 1024, Math.max(256 * 1024, Math.ceil(perSecond)));
        this.received = bytes;
        this.at = now;
        if (this.target <= bytes + this.allowance) this.wake?.();
    }

    wait(target, signal) {
        return new Promise(resolve => {
            this.target = target;
            this.wake = () => {
                signal.removeEventListener("abort", this.wake);
                this.wake = null;
                resolve();
            };
            signal.addEventListener("abort", this.wake, { once: true });
            if (signal.aborted || target <= this.received + this.allowance) this.wake();
        });
    }
}

// Batch reads to amortize File API overhead. Keep at most one read in flight.
export async function transmit(source, job, link, check, progress) {
    const { channel, high } = link;
    const payload = job.frame - HEADER;
    const step = Math.floor(BLOCK / payload) * payload;
    const hash = sha256.create();
    let offset = 0, seq = 0;
    try {
        while (offset < source.size) {
            check();
            const end = Math.min(offset + step, source.size);
            const bytes = new Uint8Array(await source.slice(offset, end).arrayBuffer());
            check();
            if (bytes.length !== end - offset) throw new Error("Short read");
            job.read += bytes.length;
            hash.update(bytes);
            for (let start = 0; start < bytes.length; start += payload) {
                const part = bytes.subarray(start, start + payload);
                check();
                const window = job.delivery;
                if (window && offset + part.length > window.received + window.allowance) {
                    await window.wait(offset + part.length, job.abort.signal);
                    check();
                }
                if (channel.bufferedAmount + part.length + HEADER > high) {
                    await waitForDrain(channel, job.abort.signal);
                    check();
                }
                channel.send(packet(job.prefix, seq++, offset, part));
                offset += part.length;
                job.queued += part.length;
                progress();
            }
        }
        check();
        return bytesToHex(hash.digest());
    } finally { hash.destroy(); }
}

// Compact small typed-array views into immutable Blob parts, then verify the reconstructed Blob.
export class Assembly {
    constructor() {
        this.parts = [];
        this.pending = [];
        this.length = 0;
    }

    append(view) {
        this.pending.push(view);
        this.length += view.length;
        if (this.length >= BLOCK) this.flush();
    }

    flush() {
        if (this.length) this.parts.push(new Blob(this.pending));
        this.pending = [];
        this.length = 0;
    }

    finish() {
        this.flush();
        const blob = new Blob(this.parts, { type: "application/octet-stream" });
        this.parts = [];
        return blob;
    }
}

export async function digestBlob(blob, check) {
    const hash = sha256.create();
    try {
        for (let start = 0; start < blob.size; start += BLOCK) {
            check();
            const bytes = await blob.slice(start, start + BLOCK).arrayBuffer();
            check();
            hash.update(new Uint8Array(bytes));
        }
        return bytesToHex(hash.digest());
    } finally { hash.destroy(); }
}

// Both views sample confirmed bytes, never source reads or buffered sends.
export class Metrics {
    constructor(start) {
        this.start = start;
        this.samples = [[start, 0]];
        this.peak = 0;
    }

    sample(now, bytes, total, complete) {
        const elapsed = Math.max(0, now - this.start) / 1000;
        const last = this.samples.at(-1);
        if (now - last[0] >= 100) this.samples.push([now, bytes]);
        while (this.samples.length > 1 && now - this.samples[1][0] >= 2000) this.samples.shift();
        const [time, previous] = this.samples[0];
        const rate = now - time >= 250 ? (bytes - previous) * 1000 / (now - time) : null;
        this.peak = Math.max(this.peak, rate ?? 0);
        const remaining = total - bytes;
        return {
            elapsed, rate, average: elapsed ? bytes / elapsed : null, peak: this.peak, remaining,
            eta: remaining && rate > 0 ? remaining / rate : null,
            percent: complete ? 100 : total ? Math.min(99, Math.floor(bytes * 100 / total)) : 0,
        };
    }
}
