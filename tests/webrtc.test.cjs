const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const control = import("../static/js/control.mjs");
const connection = import("../static/js/webrtc.mjs");
const negotiation = import("../static/js/negotiation.mjs");

const receiver = { id: "a", status: "ACTIVE", role: "RECEIVER" };
const sender = { id: "b", status: "ACTIVE", role: "SENDER" };
function pair(first = true) {
    return { id: "pair", generation: 1, status: "PAIRED", me: first ? receiver : sender,
        peer: first ? sender : receiver, expires_at: new Date(Date.now()+60000), server_time: new Date() };
}

async function endpoints() {
    const { Control } = await control;
    const sent = [[], []], log = [[], []], time = { value: 100 };
    const peers = sent.map((queue, i) => {
        const events = new Proxy({}, { get: (_, key) => value => log[i].push([key, value]) });
        const channel = { readyState: "open", send: raw => queue.push(raw), bufferedAmount: 0 };
        return new Control(channel, pair(i === 0), 1, events, () => time.value);
    });
    const drain = () => {
        for (let step = 0; step < 20 && sent.some(queue => queue.length); step++) {
            sent.forEach((queue, i) => {
                if (queue.length) peers[1-i].receive(queue.shift());
            });
        }
    };
    peers.forEach(peer => peer.start());
    return { sent, log, time, peers, drain };
}

test("channel needs both greetings and matching acknowledgement", async () => {
    const { peers, sent, drain } = await endpoints();
    assert.equal(peers[0].test("test"), false);
    peers[0].receive(sent[1].shift());
    assert.equal(peers[0].ready, false);
    drain();
    assert.ok(peers.every(peer => peer.ready && !peer.pending.size));
});

test("invalid JSON, versions, binary content, unknown commands and extra keys are rejected", async () => {
    const { parseFrame } = await control;
    const { sent } = await endpoints();
    const hello = JSON.parse(sent[0][0]);
    for (const raw of ["", "{", null, new Uint8Array(), "x".repeat(1025),
        ...[{ v: 2 }, { extra: true }, { id: "x" }, { type: "FILE" }, { replyTo: hello.id },
            { type: "TEST_MESSAGE", payload: { text: "x".repeat(121) } }].map(change => JSON.stringify({ ...hello, ...change }))]) {
        assert.equal(parseFrame(raw, pair(false), 1), null);
    }
});

test("HELLO must match role, generation, session, and both members", async () => {
    const { parseFrame } = await control;
    const { sent } = await endpoints();
    const hello = JSON.parse(sent[0][0]);
    for (const mismatch of [{ from: "b" }, { to: "x" }, { role: "SENDER" }, { session: "x" }, { generation: 2 }]) {
        const payload = { ...hello.payload, ...mismatch };
        assert.equal(parseFrame(JSON.stringify({ ...hello, payload }), pair(false), 1), null);
    }
});

test("only matching replies produce monotonic RTT and test success, duplicates are ignored", async () => {
    const { peers, sent, log, time, drain } = await endpoints();
    drain();
    time.value += 5001;
    peers[0].tick();
    peers[1].receive(sent[0].shift());
    time.value += 31;
    drain();
    assert.deepEqual(log[0].at(-1), ["pong", 31]);
    assert.ok(peers[0].test("<b>sample</b>"));
    const request = sent[0].shift();
    peers[1].receive(request);
    peers[1].receive(request);
    assert.equal(log[1].filter(([name]) => name === "received").length, 1);
    const wrong = JSON.parse(sent[1][0]);
    wrong.replyTo = wrong.id;
    wrong.id = (await control).messageId();
    peers[0].receive(JSON.stringify(wrong));
    assert.equal(log[0].filter(([name]) => name === "ack").length, 0);
    time.value += 17;
    drain();
    assert.deepEqual(log[0].at(-1), ["ack", 17]);
});

test("missing test acknowledgement, degraded heartbeat and bounded failure", async () => {
    const { peers, log, time, drain } = await endpoints();
    drain();
    peers[0].test("missing");
    for (let k=0; k<4; k++) {
        time.value += 5000;
        peers[0].tick();
    }
    const events = log[0].map(([name]) => name);
    for (const event of ["noAck", "degraded", "failure"]) assert.ok(events.includes(event));
    assert.ok(!events.includes("ack"));
    peers[0].close();
    assert.equal(peers[0].pending.size, 0);
    assert.equal(peers[0].test("closed"), false);
});

test("a channel with unreliable delivery or wrong label is declined", async () => {
    const { validChannel } = await connection;
    const { LABEL } = await control;
    const channel = { label: LABEL, protocol: LABEL, ordered: true };
    assert.ok(validChannel(channel));
    for (const change of [{ ordered:false }, { maxRetransmits:1 }, { maxPacketLifeTime:10 }, { label:"file" }]) {
        assert.ok(!validChannel({ ...channel, ...change }));
    }
});

function fakePC() {
    const calls = [];
    return {
        calls, connectionState: "new", iceConnectionState: "new",
        createDataChannel: (label, opts) => ({ label, ...opts, readyState: "connecting", close() {} }),
        createOffer: async () => ({ sdp: "offer" }),
        createAnswer: async () => ({ sdp: "answer" }),
        setLocalDescription: async d => calls.push(d.sdp),
        setRemoteDescription: async d => calls.push(d.sdp),
        addIceCandidate: async c => calls.push(c ? "ice" : "end"),
        close() { this.connectionState = "closed"; },
    };
}

async function setup(initiator) {
    const { Negotiation } = await negotiation;
    const pc = fakePC(), channels = [];
    const neg = new Negotiation(pc, initiator, 3, {
        wake() {}, failure: assert.fail, channel: ch => channels.push(ch), change() {},
    });
    await neg.start();
    return { pc, channels, neg };
}

const signal = (sequence, kind) => ({ sequence, message_id: String(sequence), kind, payload: { sdp: kind } });

test("only receiver offers, repeated start does not create another channel, answer applies once", async () => {
    const { pc, channels, neg } = await setup(true);
    await neg.start();
    assert.equal(channels.length, 1);
    assert.equal(neg.outbox[0].type, "OFFER");
    await neg.apply(3, signal(1, "ANSWER"));
    await neg.apply(3, signal(1, "ANSWER"));
    assert.deepEqual(pc.calls, ["offer", "ANSWER"]);
    assert.equal(neg.cursor, 1);
    await assert.rejects(neg.apply(3, signal(2, "OFFER")));
});

test("candidates queue until offer, end marker is applied, duplicates and stale generations ignored", async () => {
    const { pc, channels, neg } = await setup(false);
    assert.equal(channels.length, 0);
    await neg.apply(2, signal(9, "OFFER"));
    await neg.apply(3, signal(1, "ICE_CANDIDATE"));
    await neg.apply(3, signal(2, "END_OF_CANDIDATES"));
    assert.equal(pc.calls.length, 0);
    await neg.apply(3, signal(3, "OFFER"));
    await neg.apply(3, signal(3, "OFFER"));
    assert.deepEqual(pc.calls, ["OFFER", "ice", "end", "answer"]);
    assert.equal(neg.outbox[0].type, "ANSWER");
    neg.close();
    assert.equal(pc.onicecandidate, null);
    assert.equal(neg.outbox.length, 0);
});

test("remote ICE buffer is bounded and cursor never advances past failed application", async () => {
    const { neg } = await setup(false);
    for (let i=1; i<=64; i++) await neg.apply(3, signal(i, "ICE_CANDIDATE"));
    await assert.rejects(neg.apply(3, signal(65, "ICE_CANDIDATE")));
    assert.equal(neg.cursor, 64);
});

test("stats require a selected pair and classify relay on either side", async () => {
    const { connectionPath } = await negotiation;
    const stats = new Map();
    assert.equal(connectionPath(stats), "Unknown");
    stats.set("pair", { type: "candidate-pair", state: "succeeded", localCandidateId: "a", remoteCandidateId: "b" });
    stats.set("a", { candidateType: "host" });
    stats.set("b", { candidateType: "srflx" });
    assert.equal(connectionPath(stats), "Unknown");
    stats.set("transport", { type: "transport", selectedCandidatePairId: "pair" });
    assert.equal(connectionPath(stats), "Direct");
    stats.get("b").candidateType = "relay";
    assert.equal(connectionPath(stats), "Relayed");
});

test("readiness requires connected transport, open channel and verified handshake", async () => {
    const { phase } = await connection;
    const ctx = { pc: fakePC(), neg: {}, channel: {readyState:"connecting"} };
    assert.equal(phase(ctx), "NEGOTIATING");
    ctx.pc.connectionState = "connected";
    assert.equal(phase(ctx), "CONNECTING");
    ctx.channel.readyState = "open";
    assert.equal(phase(ctx), "CHANNEL_OPEN");
    ctx.control = { ready:true };
    assert.equal(phase(ctx), "READY");
    ctx.pc.iceConnectionState = "disconnected";
    assert.equal(phase(ctx), "DEGRADED");
});

test("late HTTP success cannot resurrect a closed cycle and repeated authorization stays idempotent", async () => {
    const { PeerLink } = await connection;
    let resolve, signal, count=0;
    const link = new PeerLink((_,body,s) => new Promise(done => {
        count++; resolve=done; signal=s;
    }), () => {}, () => {}, assert.fail);
    link.authorize(pair());
    link.authorize(pair());
    assert.equal(count, 1);
    link.authorize({ status:"CLOSED" });
    assert.ok(signal.aborted);
    resolve({ generation:1, messages:[] });
    await new Promise(done => setImmediate(done));
    assert.equal(link.cycle, null);
    assert.equal(link.state, "CLOSED");
});

test("failed transport restarts once per attempt and exhausted retries require a manual action", async t => {
    const { PeerLink } = await connection;
    t.mock.timers.enable({ apis:["setTimeout", "Date"], now:1000 });
    let calls = [];
    const link = new PeerLink(action => { calls.push(action); return new Promise(() => {}); }, () => {}, () => {}, fakePC);
    link.authorize(pair());
    link.fail(link.cycle);
    t.mock.timers.tick(1000);
    assert.equal(calls.at(-1), "signaling/restart");
    link.fail(link.cycle);
    t.mock.timers.tick(3000);
    link.fail(link.cycle);
    assert.equal(link.state, "FAILED");
    link.reconnect();
    assert.equal(link.attempts, 0);
    assert.equal(link.state, "RECONNECTING");
    link.close();
});

test("lost authorization stops a live attempt and delayed timer callbacks stay inert", async t => {
    const { PeerLink, LEASE } = await connection;
    t.mock.timers.enable({ apis:["setTimeout", "Date"], now:1000 });
    const link = new PeerLink(() => new Promise(() => {}), () => {}, () => {}, fakePC);
    link.authorize(pair());
    t.mock.timers.tick(LEASE+1);
    assert.equal(link.state, "SUSPENDED");
    assert.equal(link.cycle, null);
    link.close();
});

test("negotiation timeout replaces an unresponsive attempt only while authorized", async t => {
    const { PeerLink } = await connection;
    t.mock.timers.enable({ apis:["setTimeout", "Date"], now:1000 });
    const link = new PeerLink(() => new Promise(() => {}), () => {}, () => {}, fakePC);
    link.authorize(pair());
    t.mock.timers.tick(12000);
    link.authorize(pair());
    t.mock.timers.tick(8000);
    assert.equal(link.state, "RECONNECTING");
    assert.equal(link.attempts, 1);
    link.close();
});

test("peer-controlled content is displayed with textContent", () => {
    const src = readFileSync(join(__dirname, "../static/js/connection.mjs"), "utf8");
    assert.match(src, /node\.textContent = text/);
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(/);
});
