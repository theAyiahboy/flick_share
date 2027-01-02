import { duration, pose, opposite, kindOf, arrivalPlan } from "./flight.mjs";
import { formatSize } from "./selection.mjs";
import { motionPanel } from "./motion-ui.mjs";
import { profile } from "./preferences.mjs";

const symbols = {
    image:"M5 5h22v22H5z M5 23l8-9 5 5 3-3 6 7 M21 10a1 1 0 1 0 .1 0",
    video:"M4 8h16v16H4z M20 13l8-5v16l-8-5z",
    audio:"M11 23V8l15-4v15 M11 23a4 3 0 1 1-4-3h4 M26 19a4 3 0 1 1-4-3h4",
    pdf:"M7 3h12l6 6v20H7z M18 3v8h7 M11 22l4-9 5 9-9-4",
    word:"M4 7h24v18H4z M9 12l3 8 4-7 4 7 3-8",
    archive:"M4 5h24v6H4z M6 11v16h20V11 M13 16h6",
    file:"M7 3h12l6 6v20H7z M18 3v8h7 M11 17h10 M11 22h7",
    bundle:"M3 10l13-7 13 7-13 7z M3 16l13 7 13-7 M3 22l13 7 13-7",
};

const byId=id=>document.getElementById(id);
const label={up:"above",left:"left",right:"right",down:"below"};
const ms=n=>Math.round(n)+" ms";

export function throwView(engine) {
    const root=byId("throw-view");
    if (!root) {
        // An already running development server may still have a cached Phase 5 template.
        const button=document.createElement("button");
        button.type="button";
        button.className="button";
        button.textContent="Send now";
        button.hidden=true;
        byId("tx-info").after(button);
        button.onclick=()=>engine.launch(engine.job?.id,{profile:"still"});
        return { render:j=>{button.hidden=!engine.canLaunch(j?.id);} };
    }
    const stage=byId("flight-stage"), card=stage.querySelector(".flight-card");
    const caption=byId("flight-caption"), options=byId("launch-options");
    // Older Wi-Fi sessions can still serve cached two-button markup.
    if (byId("throw-now")) {
        for (const id of ["throw-now","motion-practice","motion-arm","motion-guide"]) byId(id)?.remove();
        byId("send-now").textContent="Send";
        byId("motion-off").textContent="Turn off shake";
    }
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let job, frame, fallback, playing=false, verified=false, confirmedAt=0, visibleJob;
    const readyId=()=>job?.draft && engine.online && !engine.active && engine.link === job.link &&
        engine.peer?.automatic >= job.items.length && engine.available >= job.total ? job.id :
        engine.canLaunch(engine.job?.id)?engine.job.id:null;
    const panel=motionPanel(readyId,launch,value=>{
        if (!playing) card.style.transform=value && profile(p,reduce.matches)!=="still"?
            "translateY("+value*7+"px) rotate("+value*-3+"deg)":"";
    });
    const {p,feedback,metric}=panel;
    const signal=(type,values={})=>{
        document.dispatchEvent(new CustomEvent("flick:animation",{detail:{type,...values}}));
    };

    function cancel() {
        clearTimeout(fallback);
        globalThis.cancelAnimationFrame?.(frame);
        playing=false;
        stage.classList.remove("flying");
        card.style.transform="";
        card.style.opacity="";
        for (const property of ["position","left","top","width"]) card.style[property]="";
        card.style.removeProperty("--shade");
        stage.style.removeProperty("--impact");
    }

    function launch(id,gesture={}) {
        if (!id || document.hidden || id!==readyId()) return;
        confirmedAt=performance.now();
        const direction=p.direction==="auto" ? gesture.direction ?? "up" : p.direction;
        const intent={...gesture,direction,profile:profile(p,reduce.matches)};
        if (job.draft) engine.offer(job.sources,intent);
        else engine.launch(id,intent);
    }

    function finish(entry) {
        cancel();
        stage.dataset.mode=entry?"landed":"departed";
        if (!entry) byId("flight-label").textContent=verified?"Verified":"In flight";
        caption.textContent=verified?"Verified transfer":entry?"Landed · waiting for verification":"In flight · waiting for verification";
        if (verified) feedback.play("verified");
        signal(entry?"landed":"departed");
    }

    function animate(entry,plan={delay:0,late:0,shorten:0,skip:false}) {
        cancel();
        const j=engine.job, c=j.cue;
        const local=profile(p,reduce.matches);
        if (plan.skip || local==="still" || c.profile==="still" || document.hidden) {
            signal("static",{late:plan.late});
            return finish(entry);
        }
        const visual={...c,profile:local==="soft"?"soft":c.profile};
        const d=duration(c);
        const length=entry?d.in-plan.shorten:d.out;
        const start=performance.now()+plan.delay;
        const rect=card.getBoundingClientRect();
        const horiz=["left","right"].includes(c.direction);
        const sign=["left","up"].includes(c.direction)?-1:1;
        const side=entry?opposite[c.direction]:c.direction;
        const distance={up:rect.bottom,down:innerHeight-rect.top,left:rect.right,right:innerWidth-rect.left}[side]+90;
        let last=0, frames=0, missed=0, hit=false, maximum=0;
        playing=true;
        stage.dataset.mode=entry?"incoming":"leaving";
        stage.classList.add("flying");
        Object.assign(card.style,{position:"fixed",left:rect.left+"px",top:rect.top+"px",width:rect.width+"px"});
        card.style.opacity=entry?"0":"1";
        function tick(now) {
            if (!playing || j!==engine.job || document.hidden) return cancel();
            if (now<start) {frame=requestAnimationFrame(tick);return;}
            if (!frames) {
                if (entry) feedback.play("arrival");
                else metric("First frame",ms(now-confirmedAt));
            }
            if (last) {
                maximum=Math.max(maximum,now-last);
                missed+=Math.max(0,Math.round((now-last)/16.67)-1);
            }
            last=now;
            frames++;
            // Show the actual entry edge even after a long first frame. Continue
            // on the original clock so a busy display never delays transfer.
            const t=entry && frames===1 ? 0 : Math.min(1,(now-start)/length);
            const state=pose(visual,entry,t), delta=sign*distance*state.travel;
            const x=horiz?delta:state.arc*0.55*c.spin, y=horiz?state.arc:delta;
            card.style.opacity="1";
            card.style.transform="translate3d("+x+"px,"+y+"px,0) perspective(720px) rotateX("+
                state.tilt+"deg) rotateY("+state.angle*-0.55+"deg) rotateZ("+state.angle+"deg) scale("+state.scale+")";
            card.style.setProperty("--shade",state.shadow);
            if (frames===1) signal(entry?"entry":"departure",{side,lag:Math.max(0,now-(entry?start:confirmedAt))});
            if (entry && t>=0.57 && !hit) {
                hit=true;
                feedback.play("impact");
                stage.style.setProperty("--impact","1");
            }
            if (entry && hit) stage.style.setProperty("--impact",1-state.impact);
            if (t<1) {frame=requestAnimationFrame(tick);return;}
            const elapsed=now-start;
            metric("Animation",ms(elapsed));
            metric("Frames",frames+" · "+Math.round(1000*frames/elapsed)+" fps");
            metric("Longest frame",ms(maximum));
            metric("Missed at 60 Hz",missed);
            signal("frames",{entry,frames,elapsed,missed,maximum});
            finish(entry);
        }
        if (typeof requestAnimationFrame==="function") frame=requestAnimationFrame(tick);
        else finish(entry);
    }

    function updateVisual(event) {
        const j=engine.job;
        if (!j || j.id!==event.id) return;
        const now=performance.now();
        switch (event.type) {
            case "ready":
                panel.refresh();
                stage.scrollIntoView({block:"center",behavior:"instant"});
                if (j.sender && !j.automatic) byId("send-now").focus({preventScroll:true});
                break;
            case "departure":
                panel.stop();
                feedback.play("departure");
                caption.textContent="Leaving your device";
                animate(false);
                break;
            case "incoming":
                caption.textContent="Incoming from "+label[opposite[j.cue.direction]];
                metric("Peer RTT",ms(j.cue.rtt));
                playing=true;
                fallback=setTimeout(()=>{
                    metric("Sync","Timing cue unavailable");
                    signal("fallback");
                    finish(true);
                },850);
                break;
            case "arrival": {
                if (!playing) break;
                const plan=arrivalPlan(j.cue,j.elapsed,now-j.cueAt);
                metric("Sync",plan.skip?"Late · static":plan.late?"Adapted by "+ms(plan.late):"Scheduled");
                metric("Processing",ms(performance.now()-now));
                signal("schedule",{delay:plan.delay,late:plan.late});
                animate(true,plan);
                break;
            }
            case "initiated":
                if (j.sender) {
                    metric("Control round trip",ms(j.elapsed));
                    metric("Launch to transfer",ms(now-confirmedAt));
                    signal("initiation",{latency:now-confirmedAt});
                }
                break;
            case "completed":
                verified=true;
                if (!playing) {
                    feedback.play("verified");
                    if (j.sender) byId("flight-label").textContent="Verified";
                    caption.textContent="Verified transfer";
                }
                break;
            case "failed": case "cancelled": case "rejected":
                cancel();
                panel.stop();
                if (event.type==="failed") feedback.play("failed");
                signal("cancelled");
                root.hidden=true;
        }
    }

    function render(j) {
        if (job!==j) {
            cancel();
            panel.stop();
            job=j;
            visibleJob=null;
            verified=false;
            caption.textContent="";
            byId("flight-label").textContent="";
            root.hidden=!j;
            if (!j) {
                card.querySelector("bdi").textContent="";
                card.querySelector(".flight-size").textContent="";
                card.querySelector(".flight-type").textContent="";
                return;
            }
            const kind=kindOf(j.items);
            stage.dataset.mode="offer";
            card.dataset.kind=kind;
            card.querySelector("path").setAttribute("d",symbols[kind]);
            card.querySelector("bdi").textContent=kind==="bundle"?j.items.length+" files":j.items[0].name;
            card.querySelector(".flight-type").textContent=kind;
            card.querySelector(".flight-size").textContent=formatSize(j.total);
        }
        if (!j) return;
        const ready=j.draft || j.state==="READY_TO_THROW";
        options.hidden=!ready || !j.sender || !!j.intent;
        if (ready && visibleJob!==j) {
            visibleJob=j;
            stage.dataset.mode=j.sender?"ready":"target";
            byId("flight-label").textContent=j.sender?"Ready":"Catch zone";
            caption.textContent=j.sender?"Keep a secure grip. Never release your phone.":"Ready to catch.";
            if (j.sender && !j.intent) {
                if (j.draft) stage.scrollIntoView({block:"center",behavior:"instant"});
                panel.refresh();
                panel.resume();
            }
        }
    }

    document.addEventListener("flick:transfer",e=>{
        try {updateVisual(e.detail);} catch {
            cancel();
            metric("Sync","Static fallback");
            signal("fallback");
        }
    });
    byId("send-now").addEventListener("click",()=>launch(readyId()));
    byId("transfer").addEventListener("click",()=>feedback.unlock(),true);
    byId("trust")?.addEventListener("click",()=>feedback.unlock());
    function suspend() {
        panel.release();
        cancel();
        if (["READY_TO_THROW","LAUNCHING"].includes(engine.job?.state) ||
            (engine.job?.intent && engine.job.state==="OFFER_PENDING")) engine.cancel();
    }
    document.addEventListener("visibilitychange",()=>{if (document.hidden) suspend();});
    window.addEventListener("pagehide",suspend);
    reduce.addEventListener?.("change",()=>{if (playing && reduce.matches) finish(!engine.job.sender);});
    byId("motion-preferences").addEventListener("change",()=>{
        if (playing && profile(p,reduce.matches)==="still") finish(!engine.job.sender);
    });
    return {render};
}
