const {test}=require("node:test");
const assert=require("node:assert/strict");
const {getEventListeners}=require("node:events");
const {Normalizer,Recognizer,Sensor,capabilities}=require("../static/js/gesture.mjs");
const {cue,duration,pose,opposite,arrivalPlan,kindOf}=require("../static/js/flight.mjs");
const {validMessage}=require("../static/js/file-wire.mjs");
const {messageId}=require("../static/js/control.mjs");
const {preferences,profile,defaults}=require("../static/js/preferences.mjs");

function gesture(fn,{step=16,angle=0,sensitivity="normal"}={}) {
    const filter=new Normalizer(), detector=new Recognizer(sensitivity);
    const results=[];
    for(let t=1;t<1600;t+=step) {
        const [x,y=0,z=0,r=0]=fn(t-600);
        const s=filter.sample({acceleration:{x,y,z},rotationRate:{alpha:r,beta:0,gamma:0}},angle,t);
        const hit=detector.push(s);
        if(hit)results.push(hit);
    }
    return results;
}
const flick=t=>t<0?[0]:t<110?[7,0,0,75]:t<205?[-5,0,0,60]:[0];
const shake=t=>[t<0?0:t<85?6.5:t<230?-7:t<320?6.5:0];

test("one controlled back and forth shake sends a single intent at common sample rates",()=>{
    for(const step of [10,16,20,32,40]){
        const hits=gesture(shake,{step});
        assert.equal(hits.length,1,"sample interval "+step);
        assert.equal(hits[0].direction,"right");
        assert.equal(gesture(t=>[shake(t)[0]*5],{step}).length,0);
    }
});

test("shake is ready by default, with a persistent opt out and optional calibration",()=>{
    let value;
    const storage={getItem:()=>value,setItem:(_,data)=>value=data};
    const prefs=preferences(storage);
    assert.equal(prefs.value.motion,true);
    assert.equal(prefs.value.trained,false);
    prefs.save({motion:false});
    assert.equal(preferences(storage).value.motion,false);
});

test("sensor normalization rejects incomplete values and removes a static gravity baseline",()=>{
    const f=new Normalizer();
    assert.equal(f.sample({},0,100),null);
    assert.equal(f.sample({acceleration:{x:null,y:0,z:1}},0,100),null);
    const e={accelerationIncludingGravity:{x:0,y:0,z:9.8}};
    assert.equal(f.sample(e,0,100).acc,0);
    e.accelerationIncludingGravity.x=1;
    const s=f.sample(e,0,110);
    assert.ok(s.acc>0 && s.acc<0.5);
    assert.equal(s.rotation,null);
    assert.equal(f.sample(e,0,110),null);
    assert.ok(f.sample(e,0,400).gap);
});

test("intentional flicks survive sampling variation and screen rotation",()=>{
    for(const step of [10,16,20,32,40]){
        const hits=gesture(flick,{step});
        assert.equal(hits.length,1);
        assert.equal(hits[0].direction,"right");
        assert.ok(hits[0].confidence>=0.8 && hits[0].power<1 && hits[0].speed<=1);
        assert.ok(hits[0].calibration>=0.8 && hits[0].calibration<=1.2);
    }
    assert.equal(gesture(flick,{angle:90})[0].direction,"up");
    assert.equal(gesture(flick,{angle:180})[0].direction,"left");
    assert.equal(gesture(t=>[0,0,flick(t)[0]])[0].direction,"up");
});

test("walking, rotation, impact, slow lift, excessive force and oscillation stay untriggered",()=>{
    for(const trace of [
        t=>[0.32*Math.sin(t/20)], t=>[2.3*Math.sin(t/70),1.3*Math.cos(t/70)],
        t=>[0,0,0,180],t=>[t>0 && t<22?14:0],
        t=>[t<0?0:Math.min(6,t/100)], t=>[flick(t)[0]*5],
        t=>[t<0?0:7*Math.sin(t/30)],t=>[t<0?0:t<105?6:0],
    ]) assert.equal(gesture(trace).length,0);
});

test("sensitivity changes the intentional threshold while cooldown rejects an immediate repeat",()=>{
    const gentle=t=>[0.54*flick(t)[0]];
    assert.equal(gesture(gentle,{sensitivity:"low"}).length,0);
    assert.equal(gesture(gentle,{sensitivity:"high"}).length,1);
    assert.equal(gesture(t=>flick(t<480?t:t-480)).length,1);
});

function phone() {
    const win=Object.assign(new EventTarget(),{isSecureContext:true,DeviceMotionEvent:class {},
        document:{hidden:false},screen:{orientation:Object.assign(new EventTarget(),{angle:0})}});
    const log=[];
    const sensor=new Sensor(win,m=>log.push(m),()=>assert.fail("unexpected gesture"));
    return {win,sensor,log};
}

test("pairing can request permission without reading motion before selection",async t=>{
    const {win,sensor}=phone();
    t.after(()=>sensor.stop());
    let prompts=0;
    win.DeviceMotionEvent.requestPermission=async()=>{prompts++;return "granted";};
    await Promise.all([sensor.authorize(),sensor.authorize()]);
    assert.equal(getEventListeners(win,"devicemotion").length,0);
    await sensor.enable(defaults,false);
    assert.equal(prompts,1);
    assert.equal(sensor.active,true);
    assert.equal(getEventListeners(win,"devicemotion").length,1);
    sensor.stop();
    assert.equal(getEventListeners(win,"devicemotion").length,0);
});

test("insecure, missing and denied APIs do not start sampling or repeat prompts",async()=>{
    const {win,sensor}=phone();
    let prompts=0;
    win.DeviceMotionEvent.requestPermission=async()=>{prompts++;return "denied"};
    win.isSecureContext=false;
    await sensor.enable(defaults,true);
    assert.equal(prompts,0);
    win.isSecureContext=true;
    await sensor.enable(defaults,true);
    await sensor.enable(defaults,true);
    assert.equal(prompts,1);
    assert.equal(sensor.active,false);
    delete win.DeviceMotionEvent;
    assert.equal(capabilities(win).motion,false);
    assert.equal(getEventListeners(win,"devicemotion").length,0);
});

test("permission response after cancellation cannot reactivate motion",async()=>{
    const {win,sensor}=phone();
    let allow;
    win.DeviceMotionEvent.requestPermission=()=>new Promise(resolve=>allow=resolve);
    const pending=sensor.enable(defaults,false);
    sensor.stop();
    allow("granted");
    await pending;
    assert.equal(sensor.active,false);
    assert.equal(getEventListeners(win,"devicemotion").length,0);
});

test("permission without readings stays idle and orientation change removes listeners",async t=>{
    const {win,sensor}=phone();
    t.after(()=>sensor.stop());
    await sensor.enable(defaults,true);
    assert.equal(sensor.reading,false);
    win.dispatchEvent(new Event("devicemotion"));
    assert.equal(sensor.reading,false);
    sensor.read({acceleration:{x:1,y:0,z:0}});
    assert.equal(sensor.reading,true);
    win.screen.orientation.dispatchEvent(new Event("change"));
    assert.equal(sensor.active,false);
    assert.equal(getEventListeners(win,"devicemotion").length,0);
    assert.equal(getEventListeners(win.screen.orientation,"change").length,0);
});

const job={id:messageId(),items:[{name:"sample.pdf",type:"application/pdf"}]};
test("animation controls bind compact bounded values and strictly reject arbitrary input",()=>{
    const c=cue(job,{power:4,speed:-1,direction:"unknown"},3000);
    assert.ok(validMessage(c));
    assert.deepEqual([c.kind,c.power,c.speed,c.direction,c.rtt],["pdf",100,0,"up",1000]);
    for(const patch of [{op:"THROW_2"},{id:"bad"},{flight:"bad"},{kind:"html"},{direction:"back"},
        {profile:"javascript"},{power:NaN},{speed:101},{spin:0},{count:11},{rtt:1001},{motion:[]}]) {
        assert.equal(validMessage({...c,...patch}),false);
    }
    assert.equal(validMessage({op:"FLIGHT",id:c.id,flight:c.flight,elapsed:5001}),false);
});

test("card variants and coherent bundle mass affect the trajectory",()=>{
    for (const [type,name,expected] of [["image/png","p","image"],["video/mp4","v","video"],
        ["audio/mp3","a","audio"],["","a.pdf","pdf"],["","a.docx","word"],["","a.zip","archive"],["","a","file"]]){
        assert.equal(kindOf([{type,name}]),expected);
    }
    const a=cue(job,{},0), b=cue({...job,items:[...job.items,...job.items]}, {},0);
    assert.equal(b.kind,"bundle");
    assert.ok(duration(b).out>duration(a).out);
});

test("departure accelerates through the edge and arrival uses compatible spin and settles",()=>{
    for (const direction of ["up","down","left","right"]){
        const c=cue(job,{direction},25);
        assert.equal(opposite[opposite[direction]],direction);
        const at=t=>pose(c,false,t);
        assert.ok(at(.15).travel<0);
        assert.ok(at(.9).travel-at(.8).travel>at(.6).travel-at(.5).travel);
        assert.equal(at(1).travel,1);
        const first=pose(c,true,0),last=pose(c,true,1);
        assert.equal(first.travel,-1);
        assert.equal(first.angle,at(1).angle);
        assert.ok(pose(c,true,.62).travel>0);
        assert.ok(Math.abs(last.angle)+Math.abs(last.travel)+Math.abs(last.scale-1)<1e-7);
    }
});

test("timing uses bounded intervals, adapts late flights and drops obsolete ones",()=>{
    const c=cue(job,{},40);
    const normal=arrivalPlan(c,40,40);
    assert.ok(normal.delay>0 && normal.delay<duration(c).out+40);
    assert.ok(arrivalPlan(c,420,425).shorten>0);
    assert.ok(arrivalPlan(c,1800,1810).skip);
});

test("bounded preferences survive storage, respect system motion and reset without sensor data",()=>{
    let raw;
    const storage={getItem:()=>raw,setItem:(key,value)=>raw=value};
    const first=preferences(storage);
    first.save({sound:true,haptic:true,direction:"right",sensitivity:"low",motion:true,
        profile:"soft",calibration:8,trained:true,samples:[123]});
    const second=preferences(storage);
    assert.deepEqual(second.value,{...defaults,sound:true,haptic:true,direction:"right",sensitivity:"low",
        motion:true,profile:"soft",calibration:1.2,trained:true});
    assert.equal(profile(second.value,true),"still");
    assert.equal(profile(second.value,false),"soft");
    second.reset();
    assert.deepEqual(preferences(storage).value,defaults);
    assert.deepEqual(preferences({getItem(){throw Error()}}).value,defaults);
});
