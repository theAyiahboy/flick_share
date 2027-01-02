const {test} = require("node:test");
const assert = require("node:assert/strict");
const {getEventListeners} = require("node:events");
const {createHash} = require("node:crypto");
const {setImmediate:turn} = require("node:timers/promises");
const {Transfer} = require("../static/js/transfer.mjs");
const {messageId, parseFrame} = require("../static/js/control.mjs");
const {DeliveryWindow, Metrics, digestBlob, transmit} = require("../static/js/file-data.mjs");
const {
    HEADER, MAX_BYTES, capacity, limits, manifest, validFiles, validMessage,
    framePrefix, packet, unpack, waitForDrain,
} = require("../static/js/file-wire.mjs");

const frame = 16384, payload = frame - HEADER;
const fixture = (n, name="sample.bin") => new File([new Uint8Array(n).fill(23)], name);
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const offer = files => ({op:"OFFER", id:messageId(), files:manifest(files), frame});

test("local names are normalized, de-duplicated and kept path-free", () => {
    const names = ["../folder\\résumé.pdf", "re\u0301sume\u0301.pdf", "CON.txt", "a<>:\u202e ", ".."];
    const files = manifest(names.map(name => fixture(0,name)));
    assert.deepEqual(files.map(f=>f.name), ["résumé.pdf","résumé (2).pdf","_CON.txt","a____","Unnamed file"]);
    assert.ok(files.every(f=>f.type==="application/octet-stream"));
    assert.ok(validFiles(files, 1));
    assert.equal(new Set(files.map(f=>f.id)).size, names.length);
});

test("offer validates all fields, file count, MIME, per-file and aggregate sizes", () => {
    const p = offer([fixture(3)]);
    const f = p.files[0];
    assert.ok(validMessage(p));
    for (const change of [{size:-1},{size:1.2},{size:MAX_BYTES+1},{type:"a/b\nhtml"},{id:"x"},
        {name:"../bad"},{name:"E:\\bad"},{name:"<script>"},{name:"\u202e"},{name:"é".repeat(101)},
        {name:""},{extra:0}]) {
        assert.ok(!validMessage({...p,files:[{...f,...change}]}));
    }
    assert.ok(!validMessage({...p,files:[f,f]}));
    assert.ok(!validFiles([{...f,size:3},{...f,id:messageId(),name:"two",size:2}],4));
    for (const change of [{files:[]},{id:42},{files:Array(11).fill(f)},{frame:65537},{extra:true}]) {
        assert.ok(!validMessage({...p,...change}));
    }
});

test("only an offer can use the larger v1 envelope and all transfer controls have exact schemas", () => {
    const payload = offer(Array.from({length:10},(_,i)=>fixture(1,"a".repeat(150)+i)));
    const env = {v:1,id:messageId(),replyTo:null,type:"TRANSFER",payload};
    const parse = obj=>parseFrame(JSON.stringify(obj),{},1);
    assert.ok(parse(env));
    assert.equal(parse({...env,v:2}),null);
    assert.equal(parse({...env,payload:{...payload,op:"ACCEPT"}}),null);
    assert.equal(parse({...env,payload:{...payload,extra:"x".repeat(12288)}}),null);
    for (const bad of [{op:"ACK",id:"bad"},{op:"PROGRESS",id:messageId(),file:null,bytes:0},
        {op:"ACCEPT",id:messageId(),files:[]},{op:"ERROR",id:messageId(),reason:"free text"},
        {op:"VERIFIED",id:messageId(),file:messageId(),digest:"!"},{op:"__proto__"}]) {
        assert.equal(validMessage(bad),false);
    }
});

test("memory and SCTP bounds apply before any data reads", () => {
    assert.equal(capacity({userAgent:"iPhone"}),64e6);
    assert.equal(capacity({deviceMemory:2}),64e6);
    assert.equal(capacity({userAgent:"desktop"}),512e6);
    assert.equal(limits(null).frame,16384);
    assert.equal(limits({maxMessageSize:13000}).frame,13000);
    assert.equal(limits({maxMessageSize:8000}),null);
    assert.equal(limits(null,{frame:16384,low:1000,high:16384}),null);
    assert.equal(limits(null,{frame:16384,low:0,high:5000000}),null);
});

test("frame identity, version, sequence, offset, header length and remaining bytes must match exactly", () => {
    const prefix = framePrefix(messageId(),messageId());
    const buf = packet(prefix,1,8,new Uint8Array([2,3,4]));
    const read = input=>unpack(input,prefix,1,8,3,frame);
    assert.deepEqual([...read(buf)],[2,3,4]);
    for (const pos of [0,4,20,36,40,44]) {
        const copy = buf.slice(0);
        new Uint8Array(copy)[pos] ^= 1;
        assert.equal(read(copy),null);
    }
    for (const input of [buf.slice(0,-1),new ArrayBuffer(frame+1),"text",packet(prefix,1,8,new Uint8Array(4))]) {
        assert.equal(read(input),null);
    }
    assert.equal(unpack(buf,prefix,1,8,4,frame),null);
});

function saturated() {
    return Object.assign(new EventTarget(),{readyState:"open",bufferedAmount:frame,bufferedAmountLowThreshold:0});
}

test("a full channel suspends sends until low water, with exact boundaries and a final short packet", async () => {
    const buffers = [];
    const channel = saturated();
    channel.send = buf=>buffers.push(buf);
    const job = {abort:new AbortController(),frame,prefix:framePrefix(messageId(),messageId()),read:0,queued:0};
    const source = fixture(payload*2+9);
    const result = transmit(source,job,{channel,high:frame},()=>{},()=>{});
    await turn();
    assert.equal(buffers.length,0);
    channel.bufferedAmount=0;
    channel.dispatchEvent(new Event("bufferedamountlow"));
    assert.equal(await result,digest(new Uint8Array(source.size).fill(23)));
    assert.equal(job.read,source.size);
    assert.equal(job.queued,source.size);
    assert.deepEqual(buffers.map(b=>b.byteLength),[frame,frame,HEADER+9]);
    assert.equal(getEventListeners(channel,"close").length,0);
});

test("abort, closure, error and timeout each remove every temporary drain listener", async () => {
    for (const reason of ["abort","close","error","timeout"]) {
        const channel = saturated(), controller = new AbortController();
        const pending = waitForDrain(channel,controller.signal,10);
        if (reason==="abort") controller.abort();
        else if (reason!=="timeout") channel.dispatchEvent(new Event(reason));
        await assert.rejects(pending);
        for (const key of ["close","error","bufferedamountlow"]) assert.equal(getEventListeners(channel,key).length,0);
        assert.equal(getEventListeners(controller.signal,"abort").length,0);
    }
});

test("slow feedback bounds the in-flight lead, faster feedback grows it and abort releases a waiter",async()=>{
    const credit=new DeliveryWindow(0), controller=new AbortController();
    const signal=controller.signal;
    credit.confirm(10000,1000);
    assert.equal(credit.allowance,256*1024);
    let released=false;
    const pending=credit.wait(400000,signal).then(()=>{released=true});
    credit.confirm(20000,2000);
    await turn();
    assert.equal(released,false);
    credit.confirm(250000,2250);
    await pending;
    credit.confirm(4000000,2500);
    assert.equal(credit.allowance,6*1024*1024);
    const blocked=credit.wait(15000000,signal);
    controller.abort();
    await blocked;
    assert.equal(getEventListeners(signal,"abort").length,0);
});

test("incremental SHA-256 agrees with Node for an empty Blob and multiple read blocks",async()=>{
    for (const n of [0,1100001]) {
        assert.equal(await digestBlob(fixture(n),()=>{}),digest(new Uint8Array(n).fill(23)));
    }
});

test("confirmed rate uses monotonic samples and caps completion until the final ACK", () => {
    const metrics = new Metrics(5000);
    assert.equal(metrics.sample(5000,0,0,false).percent,0);
    assert.equal(metrics.sample(5100,10,50,false).eta,null);
    const s = metrics.sample(6000,20,50,false);
    assert.deepEqual([s.elapsed,s.rate,s.average,s.percent,s.eta,s.remaining],[1,20,20,40,1.5,30]);
    assert.ok(Math.abs(metrics.sample(7200,40,50,false).rate-30/2.1)<1e-10);
    assert.equal(metrics.sample(8000,50,50,false).percent,99);
    assert.equal(metrics.sample(8100,50,50,true).percent,100);
    assert.equal(new Metrics(0).sample(1,0,0,true).percent,100);
});

// A deterministic pair of in-memory peers. The benchmark exercises actual WebRTC.
async function rig(t,limit=MAX_BYTES) {
    const clock={now:0,allowed:true};
    const events=[], frames=[], messages=[];
    const peers=[0,1].map(i=>new Transfer(limit,()=>{},e=>events.push([i,e.type]),()=>clock.now));
    const [tx,rx]=peers;
    const hooks={binary:buf=>rx.binary(buf),control:(p,i)=>peers[1-i].receive(p)};
    peers.forEach((peer,i)=>{
        const channel=Object.assign(saturated(), {bufferedAmount:0,send(buf){
            frames.push(buf);
            queueMicrotask(()=>hooks.binary(buf));
        }});
        peer.connect({
            sender:i===0,channel,frame,high:frame*2,low:frame,name:"Peer",
            authorized:()=>clock.allowed,fault:()=>peer.disconnect(),
            control(p){
                messages.push(p);
                queueMicrotask(()=>hooks.control(p,i));
                return true;
            },
        });
    });
    t.after(()=>peers.forEach(peer=>peer.disconnect()));
    await turn();
    async function start(files) {
        assert.equal(tx.offer(files),true);
        await turn();
        assert.equal(rx.job.state,"OFFER_PENDING");
        rx.decide(true);
        await until(()=>tx.job.state==="READY_TO_THROW");
        assert.ok(tx.launch(tx.job.id));
    }
    async function until(test) {
        for(let attempt=0; attempt<200 && !test();attempt++)await turn();
        assert.ok(test());
    }
    return {tx,rx,hooks,events,frames,messages,clock,start,until};
}

test("automatic receipt is bound to one session and participant and expires on reconnection",async t=>{
    const {tx,rx}=await rig(t);
    const link={...rx.link,session:"current",peerId:"first"};
    rx.allowOnce("current","second");
    rx.connect(link);
    await turn();
    assert.equal(tx.peer.automatic,undefined);
    assert.equal(tx.offer([fixture(20)],{}),false);
    rx.allowOnce("current","first");
    rx.connect(link);
    await turn();
    assert.equal(tx.peer.automatic,10);
    rx.connect(link);
    await turn();
    assert.equal(tx.peer.automatic,undefined);
    assert.equal(validMessage({...tx.peer,automatic:11}),false);
    assert.equal(validMessage({...tx.peer,automatic:true}),false);
});

test("one action offers, gets a matching READY and launches only once within the receiver budget",async t=>{
    const {tx,rx,until,messages,frames}=await rig(t,100);
    rx.allowOnce("current","first");
    rx.connect({...rx.link,session:"current",peerId:"first"});
    await turn();
    assert.equal(tx.offer([fixture(40)],{direction:"up"}),true);
    assert.equal(tx.offer([fixture(40)],{}),false);
    assert.equal(frames.length,0);
    await until(()=>tx.job.state==="COMPLETED");
    assert.equal(tx.peer.limit,60);
    assert.equal(tx.peer.automatic,9);
    assert.equal(tx.offer([fixture(61)],{}),false);
    assert.equal(tx.offer([fixture(60)],{}),true);
    await until(()=>tx.job.state==="COMPLETED");
    assert.equal(tx.peer.limit,0);
    assert.equal(tx.offer([fixture(1)],{}),false);
    assert.deepEqual(messages.filter(p=>["READY","THROW","THROW_ACK"].includes(p.op)).map(p=>p.op),
        ["READY","THROW","THROW_ACK","READY","THROW","THROW_ACK"]);
});

async function approved(t) {
    const pair=await rig(t);
    const {tx,rx}=pair;
    assert.equal(tx.launch(messageId()),false);
    assert.equal(tx.offer([]),false);
    assert.ok(tx.offer([fixture(512)]));
    assert.equal(tx.launch(tx.job.id),false);
    await turn();
    rx.decide(true);
    await turn();
    assert.equal(tx.job.state,"READY_TO_THROW");
    assert.equal(rx.job.state,"READY_TO_THROW");
    assert.equal(tx.job.read,0);
    assert.equal(pair.frames.length,0);
    return pair;
}

test("only one matching sender intent can consume a specific accepted manifest",async t=>{
    const {tx,rx,frames,messages,until}=await approved(t);
    assert.equal(tx.launch(messageId()),false);
    assert.equal(rx.launch(tx.job.id),false);
    assert.equal(tx.offer([fixture(100)]),false);
    assert.equal(tx.launch(tx.job.id,{direction:"left",speed:0.7}),true);
    assert.equal(tx.launch(tx.job.id),false);
    await until(()=>!tx.active);
    assert.equal(tx.job.state,"COMPLETED");
    assert.equal(rx.job.cue.direction,"left");
    assert.equal(messages.filter(p=>p.op==="THROW").length,1);
    assert.equal(frames.length,1);
    assert.equal(tx.launch(tx.job.id),false);
});

test("withdrawn consent, revoked authorization and expired readiness disallow launch",async t=>{
    for(const reason of ["withdraw","revoked","expired"]){
        const {tx,rx,frames,clock}=await approved(t);
        if(reason==="withdraw")rx.cancel();
        if(reason==="revoked")clock.allowed=false;
        if(reason==="expired")clock.now=120001;
        await turn();
        assert.equal(tx.launch(tx.job.id),false);
        assert.equal(frames.length,0);
    }
});

test("unrelated, duplicate and out-of-order flight controls cannot start a second queue",async t=>{
    const {tx,rx,hooks,frames,messages,events,until}=await approved(t);
    const deliver=hooks.control;
    let ack;
    hooks.control=(p,i)=>{
        if(p.op==="THROW_ACK")ack=p;
        else if(p.op!=="FLIGHT")deliver(p,i);
    };
    rx.receive({op:"FLIGHT",id:tx.job.id,flight:messageId(),elapsed:0});
    tx.launch(tx.job.id);
    await turn();
    const launch=messages.find(p=>p.op==="THROW");
    rx.receive(launch);
    tx.receive({...ack,flight:messageId()});
    assert.equal(tx.job.state,"LAUNCHING");
    assert.equal(frames.length,0);
    tx.receive(ack);
    tx.receive(ack);
    await until(()=>!tx.active);
    assert.equal(tx.job.state,"COMPLETED");
    assert.equal(frames.length,1);
    assert.equal(events.filter(([i,k])=>i===1 && k==="incoming").length,1);
    assert.equal(events.filter(([,k])=>k==="arrival").length,0);
    rx.receive(launch);
    assert.equal(rx.job.state,"COMPLETED");
});

test("mismatched object count or type fails before reading any source data",async t=>{
    for(const change of [{count:2},{kind:"pdf"}]){
        const {tx,rx,hooks,frames}=await approved(t);
        const deliver=hooks.control;
        hooks.control=(p,i)=>deliver(p.op==="THROW"?{...p,...change}:p,i);
        tx.launch(tx.job.id);
        await turn();
        assert.equal(rx.job.state,"FAILED");
        assert.equal(tx.job.read,0);
        assert.equal(frames.length,0);
    }
});

test("cancellation between departure and acknowledgement never reads the file",async t=>{
    const {tx,rx,frames}=await approved(t);
    tx.launch(tx.job.id);
    tx.cancel();
    await turn();
    assert.equal(tx.job.state,"CANCELLED");
    assert.equal(rx.job.state,"CANCELLED");
    assert.equal(tx.job.read,0);
    assert.equal(frames.length,0);
});

test("no reads before consent, overlapping offers blocked, rejection and expiry produce no bytes",async t=>{
    const {tx,rx,frames,clock}=await rig(t);
    let reads=0;
    const local={name:"file",size:50,type:"",slice(){reads++;throw Error()}};
    assert.ok(tx.offer([local]));
    assert.equal(tx.offer([local]),false);
    await turn();
    rx.decide(false);
    await turn();
    assert.equal(tx.job.state,"REJECTED");
    tx.offer([local]);
    await turn();
    clock.now+=60001;
    rx.decide(true);
    await turn();
    assert.equal(tx.job.reason,"timeout");
    assert.equal(frames.length+reads,0);
});

test("a receiver rejects unsolicited bytes, forged IDs, excessive sizes and out-of-order completion",async t=>{
    const {tx,rx,frames}=await rig(t,10);
    assert.equal(tx.offer([fixture(11)]),false);
    const other=await rig(t,10);
    other.rx.receive(offer([fixture(11)]));
    assert.equal(other.rx.job,null);
    assert.equal(other.messages.at(-1).reason,"limit");
    assert.ok(tx.offer([fixture(1)]));
    await turn();
    rx.binary(new ArrayBuffer(frame));
    await turn();
    assert.equal(tx.job.state,"FAILED");
    assert.equal(rx.job.assembly,null);
    tx.offer([fixture(1)]);
    tx.receive({op:"ACCEPT",id:messageId()});
    await turn();
    assert.equal(tx.job.state,"FAILED");
    assert.equal(frames.length,0);
    tx.offer([fixture(1)]);
    await turn();
    rx.receive({op:"COMPLETE",id:tx.job.id});
    assert.equal(rx.job.state,"FAILED");
});

test("exact boundary, empty file, short tail, verified downloads and repeated fresh consent",async t=>{
    const {tx,rx,events,frames,start,until}=await rig(t);
    await start([fixture(0),fixture(payload),fixture(payload+3)]);
    await until(()=>!tx.active);
    assert.equal(tx.job.state,"COMPLETED");
    assert.equal(rx.job.verified,3);
    assert.equal(tx.job.confirmed,2*payload+3);
    assert.equal(tx.job.stats.percent,100);
    assert.deepEqual(frames.map(buf=>buf.byteLength),[frame,frame,HEADER+3]);
    assert.deepEqual(rx.job.items.map(f=>f.blob.size),[0,payload,payload+3]);
    assert.equal(events.filter(([,type])=>type==="first-sent").length,1);
    const old=tx.job.id;
    assert.equal(tx.available,0);
    rx.reset();
    await turn();
    assert.equal(rx.job,null);
    assert.ok(tx.offer([fixture(0)]));
    await turn();
    assert.notEqual(tx.job.id,old);
    tx.receive({op:"ACK",id:old});
    rx.receive({op:"CANCEL",id:old});
    assert.equal(tx.job.state,"OFFER_PENDING");
    assert.equal(rx.job.state,"OFFER_PENDING");
    rx.decide(true);
    await until(()=>tx.job.state==="READY_TO_THROW");
    assert.ok(tx.launch(tx.job.id));
    await until(()=>!tx.active);
    assert.equal(tx.job.stats.percent,100);
    assert.equal(tx.job.stats.average,null);
});

test("FILE_END can overtake bytes, queueing is distinct from receipt and sender requires ACK",async t=>{
    const {tx,rx,hooks,frames,start,until}=await rig(t);
    hooks.binary=()=>{};
    let ack;
    const pass=hooks.control;
    hooks.control=(p,i)=>{if(p.op==="ACK")ack=p;else pass(p,i)};
    await start([fixture(payload+10)]);
    await until(()=>rx.job.digest);
    assert.equal(tx.job.queued,payload+10);
    assert.equal(tx.job.confirmed,0);
    assert.equal(rx.job.verified,0);
    for(const buf of frames)rx.binary(buf);
    await until(()=>ack);
    assert.equal(tx.job.state,"WAIT_ACK");
    assert.equal(tx.job.stats.percent,99);
    tx.receive(ack);
    assert.equal(tx.job.state,"COMPLETED");
});

test("a short burst followed by a full delivery window still receives a timed progress report",async t=>{
    const {tx,rx,messages,start}=await rig(t);
    await start([fixture(1200000)]);
    for(let i=0;i<60 && tx.active;i++)await new Promise(resolve=>setTimeout(resolve,25));
    assert.equal(tx.job.state,"COMPLETED");
    assert.equal(rx.job.state,"COMPLETED");
    const reports=messages.filter(p=>p.op==="PROGRESS");
    assert.ok(reports[0].bytes<=1048576);
    assert.equal(reports.at(-1).bytes,1200000);
    assert.equal(rx.job.progressTimer,null);
});

test("corruption stops the queue, retains verified items only and distinguishes unsent items",async t=>{
    const {tx,rx,hooks,start,until}=await rig(t);
    hooks.binary=buf=>{
        if(rx.job.index===1)new Uint8Array(buf)[HEADER]^=1;
        rx.binary(buf);
    };
    await start([fixture(2),fixture(7),fixture(3)]);
    await until(()=>!tx.active);
    assert.equal(tx.job.reason,"integrity");
    assert.deepEqual(rx.job.items.map(f=>f.status),["Verified","Failed","Not sent"]);
    assert.ok(rx.job.items[0].blob);
    assert.ok(!rx.job.items[1].blob);
    assert.equal(rx.job.assembly,null);
    assert.equal(tx.job.queued,9);
});

test("a forged verification digest cannot produce success",async t=>{
    const {tx,rx,hooks,start,until}=await rig(t);
    hooks.binary=()=>{};
    await start([fixture(7)]);
    await until(()=>rx.job.digest);
    tx.receive({op:"VERIFIED",id:tx.job.id,file:tx.job.items[0].id,digest:"0".repeat(64)});
    assert.equal(tx.job.state,"FAILED");
    assert.equal(tx.job.reason,"integrity");
});

test("duplicate frames and missing final bytes cannot be reported complete",async t=>{
    const {tx,rx,hooks,start,until,frames,clock}=await rig(t);
    hooks.binary=()=>{};
    await start([fixture(payload+1)]);
    await until(()=>rx.job.digest);
    rx.binary(frames[0]);
    rx.binary(frames[0]);
    await until(()=>!tx.active);
    assert.equal(rx.job.state,"FAILED");
    assert.equal(rx.job.assembly,null);
    await start([fixture(payload+1)]);
    await until(()=>rx.job.digest);
    rx.binary(frames[2]);
    clock.now+=30001;
    rx.binary(frames[3]);
    assert.equal(rx.job.reason,"timeout");
    assert.equal(rx.job.verified,0);
});

test("cancellation during verification drops temporary contents and suppresses stale async events",async t=>{
    const {tx,rx,hooks,start,until,frames}=await rig(t);
    hooks.binary=()=>{};
    await start([fixture(3),fixture(5)]);
    await until(()=>rx.job.digest);
    rx.binary(frames[0]);
    assert.equal(rx.job.state,"VERIFYING");
    rx.cancel();
    await turn();
    assert.equal(tx.job.state,"CANCELLED");
    assert.equal(rx.job.state,"CANCELLED");
    assert.ok(!rx.job.items[0].blob);
    assert.equal(tx.job.sources,null);
});

test("revoked authorization stops an in-flight read and a fresh job ignores the old channel",async t=>{
    const {tx,rx,clock,frames,start,until}=await rig(t);
    let release;
    const source={name:"file",type:"",size:1,slice:()=>({arrayBuffer:()=>new Promise(r=>release=r)})};
    await start([source]);
    await until(()=>release);
    clock.allowed=false;
    release(new ArrayBuffer(1));
    await turn();
    assert.equal(frames.length,0);
    assert.equal(tx.job.state,"INTERRUPTED");
    rx.disconnect();
    assert.equal(rx.job.assembly,null);
    assert.equal(tx.offer([fixture(0)]),false);
});
