import { exact, idPattern, messageId } from "./control.mjs";
import { validFlight } from "./flight.mjs";

export const FILE_LABEL = "flickshare-file-v1";
export const HEADER = 48;
export const MAX_FILES = 10;
export const MAX_BYTES = 512_000_000;
export const tuning = { frame: 16384, high: 262144, low: 65536 };
const MAGIC = 0x46534231; // FSB1
const encoder = new TextEncoder();
const validId = id => typeof id === "string" && idPattern.test(id);
const sizeIn = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const mime = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/;
const validType = t => typeof t === "string" && t.length <= 120 && mime.test(t);

export function capacity(device) {
    const mobile = /Android|Mobile|iPhone|iPad|iPod/i.test(device.userAgent) ||
        device.maxTouchPoints > 1 || device.deviceMemory <= 4;
    return mobile ? 64_000_000 : MAX_BYTES;
}

export function limits(sctp, config = tuning) {
    const { high, low, frame } = config;
    const maximum = sctp?.maxMessageSize;
    const ceiling = maximum === Infinity ? 65536 : Number.isSafeInteger(maximum) && maximum > 0 ? maximum : 16384;
    if (!sizeIn(frame, 4096, 65536) || ceiling < 12288 ||
        !sizeIn(high, frame, 4194304) || !sizeIn(low, 0, high - frame)) return null;
    return { high, low, frame: Math.min(frame, ceiling) };
}

function safeName(raw) {
    let name = raw.split(/[\\/]/).pop().normalize("NFC")
        .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\ud800-\udfff<>:"|?*]/gu, "_")
        .trim().replace(/^[. ]+|[. ]+$/g, "") || "Unnamed file";
    if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(name)) name = "_" + name;
    return name;
}

export function manifest(sources) {
    const used = new Set();
    return sources.map(file => {
        const original = safeName(file.name);
        const dot = original.lastIndexOf(".");
        const split = dot > 0 ? dot : original.length;
        let name = original;
        for (let i = 2; used.has(name.toLowerCase()); i++) {
            name = original.slice(0, split) + " (" + i + ")" + original.slice(split);
        }
        used.add(name.toLowerCase());
        const type = file.type.toLowerCase();
        return { id: messageId(), name, size: file.size, type: validType(type) ? type : "application/octet-stream" };
    });
}

export function validFiles(files, limit) {
    if (!Array.isArray(files) || !sizeIn(files.length, 1, MAX_FILES)) return false;
    const ids = new Set(), names = new Set();
    let total = 0;
    for (const file of files) {
        if (!exact(file, ["id", "name", "size", "type"])) return false;
        const { id, name, type, size } = file;
        if (!validId(id) || ids.has(id) || typeof name !== "string" || name.length > 200 ||
            encoder.encode(name).length > 200 || name !== safeName(name) || names.has(name.toLowerCase()) ||
            !validType(type) || !sizeIn(size, 0, limit) || (total += size) > limit) return false;
        ids.add(id);
        names.add(name.toLowerCase());
    }
    return true;
}

const schema = new Map([
    ["CAPS", ["limit", "frame"]], ["OFFER", ["id", "files", "frame"]],
    ["FILE_END", ["id", "file", "digest"]], ["VERIFIED", ["id", "file", "digest"]],
    ["PROGRESS", ["id", "file", "bytes"]], ["ERROR", ["id", "reason"]],
    ...["READY", "REJECT", "COMPLETE", "ACK", "CANCEL", "CANCEL_ACK"].map(op => [op, ["id"]]),
]);

export function validMessage(p) {
    if (["THROW","THROW_ACK","FLIGHT"].includes(p?.op)) return validFlight(p);
    if (p?.op === "CAPS" && Object.hasOwn(p,"automatic")) {
        return exact(p, ["op","limit","frame","automatic"]) && sizeIn(p.limit,0,MAX_BYTES) &&
            sizeIn(p.frame,4096,65536) && sizeIn(p.automatic,0,MAX_FILES);
    }
    const fields = schema.get(p?.op);
    if (!fields || !exact(p, ["op", ...fields])) return false;
    if (fields.includes("frame") && !sizeIn(p.frame, 4096, 65536)) return false;
    if (p.op === "CAPS") return sizeIn(p.limit, 0, MAX_BYTES);
    if (!validId(p.id) || (fields.includes("file") && !validId(p.file))) return false;
    if (fields.includes("digest")) return typeof p.digest === "string" && /^[a-f0-9]{64}$/.test(p.digest);
    if (p.op === "ERROR") return ["timeout", "integrity", "invalid", "io", "busy", "limit"].includes(p.reason);
    if (p.op === "PROGRESS") return sizeIn(p.bytes, 0, MAX_BYTES);
    return p.op !== "OFFER" || validFiles(p.files, MAX_BYTES);
}

function uuidBytes(value) {
    return Uint8Array.from(value.replaceAll("-", "").match(/../g), byte => parseInt(byte, 16));
}

export function framePrefix(id, file) {
    const bytes = new Uint8Array(36);
    new DataView(bytes.buffer).setUint32(0, MAGIC);
    bytes.set(uuidBytes(id), 4);
    bytes.set(uuidBytes(file), 20);
    return bytes;
}

export function packet(prefix, seq, offset, bytes) {
    const frame = new Uint8Array(HEADER + bytes.length);
    const view = new DataView(frame.buffer);
    frame.set(prefix);
    view.setUint32(36, seq);
    view.setUint32(40, offset);
    view.setUint32(44, bytes.length);
    frame.set(bytes, HEADER);
    return frame.buffer;
}

export function matches(buffer, prefix) {
    const bytes = new Uint8Array(buffer, 0, prefix.length);
    return prefix.every((byte, i) => bytes[i] === byte);
}

export function unpack(buffer, prefix, seq, offset, remaining, frame) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength <= HEADER || buffer.byteLength > frame ||
        !matches(buffer, prefix)) return null;
    const view = new DataView(buffer);
    const length = Math.min(frame - HEADER, remaining);
    if (view.getUint32(36) !== seq || view.getUint32(40) !== offset ||
        view.getUint32(44) !== length || buffer.byteLength !== HEADER + length) return null;
    return new Uint8Array(buffer, HEADER);
}

// Call only on overflow. Re-check after installing listeners to cover a racing drain.
export function waitForDrain(channel, signal, timeout = 15000) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(fail, timeout);
        function finish(ok) {
            clearTimeout(timer);
            channel.removeEventListener("bufferedamountlow", drained);
            channel.removeEventListener("close", fail);
            channel.removeEventListener("error", fail);
            signal.removeEventListener("abort", fail);
            if (ok) resolve();
            else reject(new Error("File channel unavailable"));
        }
        function fail() { finish(false); }
        function drained() {
            if (signal.aborted || channel.readyState !== "open") fail();
            else if (channel.bufferedAmount <= channel.bufferedAmountLowThreshold) finish(true);
        }
        channel.addEventListener("bufferedamountlow", drained);
        channel.addEventListener("close", fail);
        channel.addEventListener("error", fail);
        signal.addEventListener("abort", fail);
        drained();
    });
}
