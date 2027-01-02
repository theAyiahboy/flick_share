import { Sensor, capabilities, cooldown } from "./gesture.mjs";
import { Feedback, preferences } from "./preferences.mjs";

export function motionPanel(readyId = ()=>null, flick = ()=>{}, anticipate = ()=>{}) {
    const el=id=>document.getElementById(id);
    const prefs=preferences(), p=prefs.value, feedback=new Feedback(p);
    const api=capabilities(window);
    const diagnostics=el("motion-metrics"), rows=new Map();
    function metric(label,value) {
        if (!diagnostics) return;
        if (!rows.has(label)) {
            const term=document.createElement("dt"), field=document.createElement("dd");
            term.textContent=label;
            diagnostics.append(term,field);
            rows.set(label,field);
        }
        rows.get(label).textContent=String(value);
    }
    for (const [name,available] of Object.entries(api)) metric(name==="permission"?"Permission API":name,available?"Yes":"No");
    const inputs=[...document.querySelectorAll("[data-pref]")];
    const practice=el("motion-practice"), off=el("motion-off");
    let armedId=null, until=0, lastPaint=0, painted="", awaiting=false, resumeTimer;
    const sensor=new Sensor(window,report,detected);

    function refresh() {
        for (const input of inputs) {
            const name=input.dataset.pref;
            if (input.type==="checkbox") input.checked=p[name];
            else input.value=p[name];
        }
        if (practice) practice.disabled=!!sensor.active || awaiting;
        off.hidden=!sensor.active && !awaiting;
        metric("Sensitivity",p.sensitivity);
        metric("Calibration",p.trained?"Practiced":"Uncalibrated");
        metric("Permission",sensor.permission);
        metric("Reading now",sensor.reading?"Yes":"No");
        metric("State",sensor.gesture?.state ?? "Idle");
    }

    function report(message,sample) {
        if (!sample) {
            painted="";
            anticipate(0);
            refresh();
        }
        if (sample && armedId && readyId()!==armedId) return stop();
        if (sample && !sample.gap && sensor.gesture.motion) anticipate(Math.min(1,sample.acc/9));
        else anticipate(0);
        const description=sample && sensor.practice ? "Practice · "+message.replace("to send","to practice") : message;
        if (painted!==description) {
            el("motion-result").textContent=description;
            painted=description;
        }
        if (sample && performance.now()-lastPaint>150) {
            lastPaint=performance.now();
            metric("Reading now","Yes");
            metric("Rate",Math.round(sensor.hz)+" Hz");
            metric("Acceleration",sample.acc.toFixed(1)+" m/s²");
            metric("Rotation",sample.rotation==null?"Unavailable":Math.round(sample.rotation)+" °/s");
            metric("State",sensor.gesture.state);
            metric("Confidence",Math.round(sensor.gesture.confidence*100)+"%");
        }
    }

    function detected(hit,training) {
        const id=armedId;
        armedId=null;
        anticipate(0);
        until=performance.now()+cooldown;
        metric("Recognition",Math.round(hit.duration)+" ms");
        metric("Last gesture",hit.direction+" · "+Math.round(hit.confidence*100)+"%");
        if (training) {
            prefs.save({calibration:hit.calibration,trained:true});
            report("Practice complete. No files sent.");
            feedback.play("armed");
        } else if (id && id===readyId() && !document.hidden) {
            flick(id,hit);
        }
        refresh();
    }

    function stop(message="") {
        clearTimeout(resumeTimer);
        awaiting=false;
        armedId=null;
        sensor.stop();
        anticipate(0);
        el("motion-result").textContent=message;
        refresh();
    }

    async function enable(training) {
        if (awaiting || sensor.active || document.hidden) return;
        if (!training && (!readyId() || !p.motion)) return;
        if (performance.now()<until) {
            if (training) return report("Pause briefly, then try again.");
            const id=readyId();
            resumeTimer=setTimeout(()=>{ if (readyId()===id) enable(false); },until-performance.now()+1);
            return report("Hold still for a moment.");
        }
        awaiting=true;
        armedId=training?null:readyId();
        feedback.unlock();
        refresh();
        await sensor.enable(p,training);
        awaiting=false;
        refresh();
    }

    practice?.addEventListener("click",()=>enable(true));
    off.addEventListener("click",()=>{
        if (!practice) prefs.save({motion:false});
        stop(practice?"Practice stopped.":"Shake is off. Tap Send instead.");
    });
    // Use the existing pairing or browse tap for browsers requiring user activation.
    // No listener is attached until an eligible selection is ready.
    function prepare() {
        if (p.motion && api.secure && api.permission) sensor.authorize().then(refresh);
    }
    if (el("picker")) {
        document.addEventListener("flick:joining",prepare);
        el("browse").addEventListener("click",prepare,true);
    }
    for (const input of inputs) input.addEventListener("change",()=>{
        const name=input.dataset.pref;
        prefs.save({[name]:input.type==="checkbox"?input.checked:input.value});
        if (name==="sound") {
            if (p.sound) feedback.unlock();
            else feedback.close();
        }
        if (["motion","sensitivity","direction"].includes(name)) {
            stop();
            if (readyId()) resume();
        }
        refresh();
    });
    el("motion-reset").addEventListener("click",()=>{
        prefs.reset();
        feedback.close();
        stop("Sharing defaults restored.");
        if (readyId()) resume();
    });
    el("feedback-support").textContent=(api.audio?"Sound requires a tap.":"Audio unavailable.")+
        (api.haptic?" Vibration depends on device settings.":" Vibration unavailable.")+
        " System reduced motion always takes priority.";
    if (practice && (!api.secure || !api.motion)) {
        el("motion-guide").textContent=!api.secure?"Motion needs trusted HTTPS. Manual sharing is available.":
            "This browser has no motion API. Use the manual controls.";
    }
    function release() { stop(); feedback.close(); }
    document.addEventListener("visibilitychange",()=>{if (document.hidden) release();});
    window.addEventListener("pagehide",release);
    refresh();
    function resume() {
        if (!p.motion) return report("Shake is off. Tap Send instead.");
        if (!api.secure || !api.motion) {
            if (navigator.maxTouchPoints) report(!api.secure ?
                "Shake needs trusted HTTPS. Tap Send instead." : "Motion unavailable. Tap Send instead.");
            return;
        }
        enable(false);
    }
    return {p,feedback,metric,refresh,stop,release,resume};
}
