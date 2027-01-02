// Django rejects the request before its view runs on CSRF failure. Only that
// specific response is safe to retry. Concurrent tabs can rotate the cookie.
export function verifiedPost(initial, refresh) {
    let token = initial, updating;
    return async function run(send, signal) {
        const used = token;
        try {
            return await send(used);
        } catch (issue) {
            if (issue.status !== 403 || issue.code !== "csrf" || signal?.aborted) throw issue;
        }
        if (token === used) {
            updating ??= refresh().finally(() => { updating = null; });
            token = await updating;
        }
        signal?.throwIfAborted();
        return send(token);
    };
}

export function phoneAddress(location, localOnly = false) {
    if (localOnly || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return null;
    return new URL("/send/", location.origin).href;
}

// The decoder must never navigate to a URL supplied by an unknown QR.
export function scannedToken(text, origin) {
    const prefix = origin + "/send/#invite=";
    if (typeof text !== "string" || !text.startsWith(prefix)) return null;
    const token = text.slice(prefix.length);
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export function scanInvitation(location, history) {
    if (!location.hash.startsWith("#invite=")) return null;
    const token = location.hash.slice(8);
    history.replaceState(history.state, "", location.pathname + location.search);
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : "";
}

export function joinData(device, invitation, code) {
    if (invitation) return { ...device, invitation };
    return /^[0-9]{6}$/.test(code) ? { ...device, code } : null;
}

export function remaining(deadline, now) {
    const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export async function copyCode(clipboard, code) {
    try {
        await clipboard.writeText(code);
        return "Code copied.";
    } catch {
        return "Select the digits to copy the code manually.";
    }
}

export function pollDelay(status, failures) {
    if (failures) return failures <= 4 ? 1000 * 2 ** failures : null;
    if (status === "PAIRED") return 8000;
    return ["WAITING", "APPROVAL_PENDING"].includes(status) ? 2000 : null;
}

// One timer and one authoritative request. User actions supersede status reads.
export function scheduler(clock = globalThis) {
    let timer;
    let active;
    function cancel() {
        clock.clearTimeout(timer);
        active?.abort();
        active = null;
    }
    return {
        cancel,
        schedule(callback, delay) {
            clock.clearTimeout(timer);
            if (delay !== null) timer = clock.setTimeout(callback, delay);
        },
        async run(task, onResult, onError) {
            cancel();
            const controller = new AbortController();
            active = controller;
            const timeout = clock.setTimeout(() => controller.abort(), 10000);
            try {
                const result = await task(controller.signal);
                if (controller === active && !controller.signal.aborted) onResult(result);
            } catch (error) {
                if (controller === active) onError(error);
            } finally {
                clock.clearTimeout(timeout);
                if (controller === active) active = null;
            }
        },
    };
}
