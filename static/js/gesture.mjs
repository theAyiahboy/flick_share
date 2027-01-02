import { clamp } from "./flight.mjs";

const magnitude = v => Math.hypot(...v);
const blend = (a,b,k) => a.map((x,i)=>x+(b[i]-x)*k);
const vector = (v,keys) => keys.every(k=>Number.isFinite(v?.[k])) ? keys.map(k=>v[k]) : null;
const axes = ["x","y","z"];

export class Normalizer {
    reset() {
        this.gravity = this.last = this.filtered = null;
    }

    sample(event, angle, now) {
        const linear = vector(event.acceleration,axes);
        const raw = vector(event.accelerationIncludingGravity,axes);
        const gyro = vector(event.rotationRate,["alpha","beta","gamma"]);
        if ((!linear && !raw) || !Number.isFinite(now) || now <= this.last) return null;
        const gap = this.last !== null && this.last !== undefined && now-this.last > 160;
        if (gap || this.angle !== angle) this.reset();
        const dt = this.last == null ? clamp(Number(event.interval)||16,5,80) : now-this.last;
        this.last = now;
        this.angle = angle;
        if (raw) this.gravity = blend(this.gravity ?? raw, raw, 1-Math.exp(-dt/400));
        const xyz = linear ?? raw.map((x,i)=>x-this.gravity[i]);
        const a = angle*Math.PI/180, cos = Math.cos(a), sin = Math.sin(a);
        const [x,y,z] = xyz;
        const rotated = [x*cos-y*sin,x*sin+y*cos,z];
        this.filtered = blend(this.filtered ?? rotated,rotated,1-Math.exp(-dt/24));
        return { now, dt, gap, v:this.filtered, acc:magnitude(this.filtered),
            raw:magnitude(xyz), rotation:gyro ? magnitude(gyro) : null };
    }
}

export const quietPeriod = 450;
export const cooldown = 1200;

export class Recognizer {
    constructor(sensitivity="normal", calibration=1) {
        this.threshold = ({low:5.3, normal:4.1, high:3.2}[sensitivity] ?? 4.1)*clamp(calibration,0.8,1.2);
        this.reset();
    }

    reset(reason="Hold still") {
        this.state="STABILIZING";
        this.stable=0;
        this.confidence=0;
        this.phase=reason;
        this.motion=null;
        this.lastAcc=0;
        this.unsteady=0;
    }

    push(s) {
        const {now,dt,v,acc,rotation,raw}=s;
        const turn=rotation ?? 0;
        const jerk=(acc-this.lastAcc)*1000/Math.max(dt,5);
        this.lastAcc=acc;
        const still=acc<1.15 && turn<38;
        if (s.gap || raw>24 || turn>420 || !Number.isFinite(acc+turn)) {
            this.reset(s.gap?"Readings interrupted":"Try a gentler flick");
            return;
        }
        if (this.state==="COOLDOWN") {
            if (now<this.until) return;
            this.reset();
        }
        if (this.state==="STABILIZING") {
            this.stable=still ? this.stable+Math.min(dt,65) : 0;
            if (this.stable>=quietPeriod) {
                this.state="ARMED";
                this.phase="Shake once to send";
            }
            return;
        }
        if (!this.motion) {
            if (acc<this.threshold*0.65) {
                if (!still) this.unsteady=(this.unsteady||0)+dt;
                else this.unsteady=0;
                if (this.unsteady>120) this.reset();
                return;
            }
            if (jerk<21) return this.reset("Start from rest");
            this.motion={start:now,axis:v.map(x=>x/acc),peak:0,jerk,forward:0,brake:0,back:0,
                energy:0,stable:0,samples:0,rotation:0,phase:1};
            this.state="TRACKING";
            this.phase="Following movement";
        }
        const m=this.motion, elapsed=now-m.start;
        const dot=v.reduce((sum,x,i)=>sum+x*m.axis[i],0);
        const time=Math.min(dt,55)/1000;
        m.samples++;
        m.peak=Math.max(m.peak,acc);
        m.jerk=Math.max(m.jerk,jerk);
        m.rotation=Math.max(m.rotation,turn);
        m.energy+=acc*time;
        // A gentle back-and-forth shake can finish with one return impulse.
        // Reject continued oscillation instead of retriggering on every peak.
        if (dot < -this.threshold*0.35 && elapsed>=35) {
            if (m.phase===3) return this.reset("Repeated motion ignored");
            if (m.phase===1) m.brakingAt=elapsed;
            m.phase=2;
        }
        if (m.phase===2 && dot>this.threshold*0.6) {
            if (elapsed<100 || elapsed-m.brakingAt<45 || m.brake<0.14) return this.reset("Hold still");
            m.phase=3;
        }
        if (m.phase===1) m.forward+=Math.max(0,dot)*time;
        else if (m.phase===2) m.brake+=Math.max(0,-dot)*time;
        else m.back+=Math.max(0,dot)*time;
        if (elapsed>550) return this.reset("Pause, then try a shorter flick");
        m.stable=still ? m.stable+Math.min(dt,50) : 0;
        const alignment=(m.forward+m.brake+m.back)/(m.energy||1);
        const brake=m.brake/(m.forward+m.back||1);
        this.confidence=clamp(0.28*Math.min(m.peak/this.threshold,1)+0.24*alignment+
            0.22*Math.min(brake/0.38,1)+0.14*Math.min(m.jerk/85,1)+
            0.12*Math.min(m.rotation/75,1),0,1);
        if (m.stable<95) return;
        const active=elapsed-m.stable;
        if (active<70 || active>410 || m.samples<5 || m.peak<this.threshold || m.peak>18 ||
            m.forward<0.18 || brake<0.19 || brake>1.9 || alignment<0.78 || this.confidence<0.8 ||
            (m.phase===3 && (m.back<0.09 || brake<0.38))) {
            return this.reset("Hold steady, then shake once.");
        }
        const [x,y,z]=m.axis;
        const direction=Math.abs(z)>Math.max(Math.abs(x),Math.abs(y))?"up":
            Math.abs(x)>Math.abs(y)?(x<0?"left":"right"):(y<0?"down":"up");
        this.state="COOLDOWN";
        this.phase="Flick recognized";
        this.until=now+cooldown;
        this.motion=null;
        return {direction,spin:x<0?-1:1,power:clamp(m.peak/12,0,1),
            speed:clamp(m.forward/0.85,0,1),duration:elapsed,confidence:this.confidence,
            calibration:clamp(m.peak/6.2,0.8,1.2)};
    }
}

export function capabilities(win) {
    return { secure:!!win.isSecureContext, motion:!!win.DeviceMotionEvent,
        permission:typeof win.DeviceMotionEvent?.requestPermission==="function",
        orientation:!!win.DeviceOrientationEvent, haptic:typeof win.navigator?.vibrate==="function",
        audio:!!(win.AudioContext || win.webkitAudioContext) };
}

// Permission and sample lifetime are separate. Permission by itself never arms a throw.
export class Sensor {
    constructor(win, status, detected) {
        this.win=win;
        this.status=status;
        this.detected=detected;
        this.seq=0;
        this.permission="Not requested";
        this.onSample=e=>this.read(e);
        this.onRotate=()=>this.stop("Orientation changed. Start again.");
    }

    // Called during a sender tap. Permission alone never starts sampling.
    async authorize() {
        const w=this.win, api=capabilities(w);
        if (!api.secure || !api.motion || w.document.hidden) return false;
        if (this.permission==="Denied") return false;
        if (!api.permission) { this.permission="No prompt required"; return true; }
        if (this.permission==="Granted") return true;
        if (!this.pending) {
            this.pending=(async()=>{
                try {
                    const result=await w.DeviceMotionEvent.requestPermission();
                    this.permission=result==="granted"?"Granted":"Denied";
                } catch {
                    this.permission="Denied";
                }
                return this.permission==="Granted";
            })();
        }
        return this.pending;
    }

    async enable(preferences, practice) {
        this.stop();
        const w=this.win, id=this.seq, api=capabilities(w);
        if (!api.secure) return this.status("Shake needs trusted HTTPS. Tap Send instead.");
        if (!api.motion) return this.status("Motion sensors unavailable. Tap Send instead.");
        const allowed=await this.authorize();
        if (id!==this.seq || w.document.hidden) return;
        if (!allowed) return this.status("Motion permission unavailable. Tap Send instead.");
        this.practice=practice;
        this.filter=new Normalizer();
        this.gesture=new Recognizer(preferences.sensitivity,preferences.calibration);
        this.angle=this.orientation();
        this.hz=0;
        this.last=performance.now();
        this.reading=false;
        this.active=true;
        this.status("Waiting for usable readings…");
        w.addEventListener("devicemotion",this.onSample);
        w.screen?.orientation?.addEventListener?.("change",this.onRotate);
        this.watch=setInterval(()=>{
            if (performance.now()-this.last>(this.reading?1250:3500)) this.stop("No usable motion readings. Use manual Send.");
        },300);
        this.expiry=setTimeout(()=>this.stop(practice?"Practice paused.":"Shake paused. Tap Send or select files again."),45000);
    }

    orientation() {
        return Number(this.win.screen?.orientation?.angle ?? this.win.orientation) || 0;
    }

    read(event) {
        if (!this.active) return;
        if (this.win.document.hidden || this.orientation()!==this.angle) return this.onRotate();
        const now=performance.now();
        const stamp=event.timeStamp;
        if (stamp>0 && stamp<1e10 && (now-stamp>180 || stamp-now>100)) return;
        const s=this.filter.sample(event,this.angle,now);
        if (!s) return;
        this.last=now;
        this.reading=true;
        this.hz=this.hz ? this.hz*0.85+0.15*1000/Math.max(s.dt,5) : 1000/s.dt;
        const hit=this.gesture.push(s);
        this.status(this.gesture.phase,s);
        if (hit) {
            const practice=this.practice;
            this.stop();
            this.detected(hit,practice);
        }
    }

    stop(message) {
        this.seq++;
        this.win.removeEventListener("devicemotion",this.onSample);
        this.win.screen?.orientation?.removeEventListener?.("change",this.onRotate);
        clearInterval(this.watch);
        clearTimeout(this.expiry);
        this.active=this.reading=false;
        this.filter=this.gesture=null;
        if (message) this.status(message);
    }
}
