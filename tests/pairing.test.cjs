const assert = require("node:assert/strict");
const { test } = require("node:test");
const { randomBytes } = require("node:crypto");
const pairing = import("../static/js/pairing.mjs");
const scanner = import("../static/js/scanner.mjs");

test("concurrent stale page requests refresh once and retry exactly once", async () => {
    const {verifiedPost}=await pairing;
    let refreshes=0, attempts=0;
    const post=verifiedPost(1,async()=>{refreshes++;return 2;});
    const send=async generation=>{
        attempts++;
        if (generation===1) throw {status:403,code:"csrf"};
        return generation;
    };
    assert.deepEqual(await Promise.all([post(send),post(send)]),[2,2]);
    assert.equal(refreshes,1);
    assert.equal(attempts,4);
    assert.equal(await post(send),2);
    assert.equal(refreshes,1);
});

test("repeated rejection, cancellation and ambiguous failures cannot loop or replay a mutation",async()=>{
    const {verifiedPost}=await pairing;
    for (const [status,code,expected] of [[403,"csrf",2],[403,"unauthorized",1],[409,"conflict",1],[503,"temporary",1]]) {
        let sent=0;
        const post=verifiedPost(1,async()=>2);
        await assert.rejects(post(async()=>{sent++;throw {status,code};}));
        assert.equal(sent,expected);
    }
    const controller=new AbortController();
    const post=verifiedPost(1,async()=>{controller.abort();return 2;});
    let sent=0;
    await assert.rejects(post(async()=>{sent++;throw {status:403,code:"csrf"};},controller.signal));
    assert.equal(sent,1);
});

test("opening or declining photo mode never invokes the camera, and a retry needs a fresh tap", async t => {
    const { installScanner } = await scanner;
    const controls = new Map();
    function element(selector) {
        if (!controls.has(selector)) {
            const events = {};
            controls.set(selector, {
                classList: { add() {}, remove() {} },
                querySelector: element,
                addEventListener(name, handler) { events[name] = handler; },
                click() { events.click(); },
                focus() {},
            });
        }
        return controls.get(selector);
    }
    const dialog = element("#connect");
    dialog.showModal = () => { dialog.open = true; };
    const camera = element("input[capture]");
    camera.click = t.mock.fn();
    const panel = element(".scanner");
    panel.hidden = true;
    const doc = { ...element("document"), createElement: () => ({ getContext() {} }) };
    const win = { ...element("window"), isSecureContext: false };
    const previous = { window: globalThis.window, document: globalThis.document };
    t.after(() => {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete globalThis[key];
            else globalThis[key] = value;
        }
    });
    Object.assign(globalThis, { window: win, document: doc });
    const controller = installScanner(dialog, assert.fail);
    element("#manual").addEventListener("click", () => controller.setReady(false));
    element("#scan-open").click();
    assert.equal(panel.hidden, false);
    assert.match(element("#scan-guide").textContent, /Use Photo/);
    element("#scan-decline").click();
    assert.equal(panel.hidden, true);
    element("#scan-instead").click();
    assert.equal(camera.click.mock.callCount(), 0);
    element("#scan-start").click();
    assert.equal(camera.click.mock.callCount(), 1);
    element("#scan-decline").click();
    element("#scan-instead").click();
    assert.equal(camera.click.mock.callCount(), 1);
});

test("scanner keeps the full photo and retries a higher detail center on portrait and landscape images", async () => {
    const { scanRegion } = await scanner;
    for (const [width, height] of [[3024, 4032], [4032, 3024]]) {
        const full = scanRegion(width, height, false, false);
        assert.equal(full.w, width);
        assert.equal(full.h, height);
        assert.equal(Math.max(full.outputWidth, full.outputHeight), 1600);
        const crop = scanRegion(width, height, false, true);
        assert.ok(Math.abs(2 * crop.x + crop.w - width) <= 1);
        assert.ok(Math.abs(2 * crop.y + crop.h - height) <= 1);
        assert.equal(crop.w, crop.h);
        assert.ok(crop.outputWidth / crop.w > full.outputWidth / full.w);
    }
});

test("scanner bounds both live views and does not upscale small frames", async () => {
    const { scanRegion } = await scanner;
    for (const center of [true, false]) {
        for (const [width, height] of [[1920, 1080], [1080, 1920], [320, 240]]) {
            const view = scanRegion(width, height, true, center);
            assert.ok(view.outputWidth <= Math.min(view.w, 960));
            assert.ok(view.outputHeight <= Math.min(view.h, 960));
            assert.ok(view.x >= 0 && view.x + view.w <= width);
            assert.ok(view.y >= 0 && view.y + view.h <= height);
        }
    }
});

test("scanner accepts only an exact same-origin Flick Share invitation", async () => {
    const { scannedToken } = await pairing;
    const origin = "http://192.168.1.4:8001";
    const token = randomBytes(32).toString("base64url");
    const link = origin + "/send/#invite=" + token;
    assert.ok(scannedToken(link, origin) === token);
    for (const other of [null, "unrelated", link.slice(0, -1), link + "!", link.replace("8001", "8000"),
        link.replace("192.168.1.4", "127.0.0.1"), link.replace("/send/", "/receive/"),
        link.replace("/send/", "/send/?extra=1"), link.replace("http:", "https:")]) {
        assert.ok(scannedToken(other, origin) === null);
    }
});

test("loopback invitations never advertise a phone destination", async () => {
    const { phoneAddress } = await pairing;
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
        assert.equal(phoneAddress(new URL("http://" + host + ":8000/receive/")), null);
    }
    assert.equal(phoneAddress(new URL("http://192.168.1.4:8001/receive/"), true), null);
});

test("the phone fallback keeps the actual Wi-Fi host and port without any invitation", async () => {
    const { phoneAddress } = await pairing;
    const page = new URL("http://192.168.1.4:8001/receive/?view=1#sample");
    assert.equal(phoneAddress(page), "http://192.168.1.4:8001/send/");
});

test("manual joining preserves zeros and requires exactly six ASCII digits", async () => {
    const { joinData } = await pairing;
    const device = { name: "Phone", type: "phone" };
    const code = "0" + String(12345);
    assert.ok(joinData(device, null, code).code === code);
    for (const input of ["", "123", " 12345", "12345x", "1234567", "１２３４５６"]) {
        assert.equal(joinData(device, null, input), null);
    }
});

test("QR fragments are removed before confirmation and exclude manual code", async () => {
    const { scanInvitation, joinData } = await pairing;
    const token = randomBytes(32).toString("base64url");
    const location = { hash: "#invite=" + token, pathname: "/send/", search: "?view=1" };
    const history = { replaceState: (_, title, path) => { history.path = path; } };
    const invitation = scanInvitation(location, history);
    assert.equal(history.path, "/send/?view=1");
    assert.ok(invitation === token);
    assert.deepEqual(Object.keys(joinData({}, invitation, "unused")), ["invitation"]);
    location.hash = "#invite=broken";
    assert.equal(scanInvitation(location, history), "");
    location.hash = "#other";
    assert.equal(scanInvitation(location, history), null);
});

test("countdown rounds up, reconciles elapsed time and stops at zero", async () => {
    const { remaining } = await pairing;
    assert.equal(remaining(300000, 0), "5:00");
    assert.equal(remaining(300000, 51001), "4:09");
    assert.equal(remaining(300000, 299999), "0:01");
    assert.equal(remaining(300000, 309999), "0:00");
});

test("copy reports success only after browser permission and falls back safely", async () => {
    const { copyCode } = await pairing;
    let value;
    assert.match(await copyCode({ writeText: async text => { value = text; } }, "sample"), /copied/);
    assert.equal(value, "sample");
    assert.match(await copyCode(undefined, "sample"), /manually/);
    assert.match(await copyCode({ writeText: async () => { throw Error(); } }, "sample"), /manually/);
});

test("foreground polling slows after approval, stops on closure and bounds failures", async () => {
    const { pollDelay } = await pairing;
    assert.equal(pollDelay("WAITING"), 2000);
    assert.equal(pollDelay("APPROVAL_PENDING"), 2000);
    assert.equal(pollDelay("PAIRED"), 8000);
    for (const status of ["IDLE", "EXPIRED", "CLOSED"]) assert.equal(pollDelay(status), null);
    assert.deepEqual([1, 2, 3, 4, 5].map(n => pollDelay("PAIRED", n)), [2000, 4000, 8000, 16000, null]);
});

test("a newer decision supersedes an outstanding status request", async () => {
    const { scheduler } = await pairing;
    const queue = scheduler();
    const events = [];
    let finish, signal;
    const slow = queue.run(s => new Promise(done => { signal = s; finish = done; }),
        state => events.push(state), assert.fail);
    await queue.run(async () => "PAIRED", state => events.push(state), assert.fail);
    assert.ok(signal.aborted);
    finish("APPROVAL_PENDING");
    await slow;
    assert.deepEqual(events, ["PAIRED"]);
});

test("leaving the page cancels retries and discards late errors", async () => {
    const { scheduler } = await pairing;
    const clock = { timers: new Set(), setTimeout(fn) { this.timers.add(fn); return fn; },
        clearTimeout(fn) { this.timers.delete(fn); } };
    const queue = scheduler(clock);
    queue.schedule(assert.fail, 2000);
    let reject;
    const request = queue.run(() => new Promise((_, fail) => { reject = fail; }), assert.fail, assert.fail);
    assert.equal(clock.timers.size, 1);
    queue.cancel();
    reject(new Error("cancelled"));
    await request;
    assert.equal(clock.timers.size, 0);
});
