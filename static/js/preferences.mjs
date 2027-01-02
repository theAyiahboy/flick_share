import { clamp } from "./flight.mjs";

export const defaults = Object.freeze({motion:true, calibration:1, trained:false, sensitivity:"normal",
    direction:"auto", profile:"full", reduce:false, sound:false, haptic:false});
const choices = {sensitivity:["normal","high","low"],direction:["auto","left","right","up","down"],
    profile:["full","soft","still"]};
const storageKey="flick.sharing.v1";

export function preferences(storage) {
    const value={...defaults};
    function update(input) {
        for (const key of Object.keys(defaults)) {
            const field=input?.[key];
            if (key==="calibration" && Number.isFinite(field)) value[key]=clamp(field,0.8,1.2);
            else if (choices[key]?.includes(field) ||
                (typeof defaults[key]==="boolean" && typeof field==="boolean")) value[key]=field;
        }
    }
    try { update(JSON.parse((storage ?? globalThis.localStorage).getItem(storageKey))); } catch { /* Optional */ }
    function save(input) {
        update(input);
        try { (storage ?? globalThis.localStorage).setItem(storageKey,JSON.stringify(value)); } catch { /* In memory */ }
    }
    return {value,save,reset:()=>save(defaults)};
}

export function profile(p, systemReduce) {
    return p.reduce || systemReduce ? "still" : p.profile;
}

// Short original, nonmusical movement and impact effects generated in the browser.
export class Feedback {
    constructor(p) { this.p=p; }

    unlock() {
        const Audio=window.AudioContext || window.webkitAudioContext;
        if (!Audio || !this.p.sound) return;
        clearTimeout(this.release);
        this.release=setTimeout(()=>this.close(),180000);
        try {
            this.context ??= new Audio();
            this.context.resume().catch(()=>{});
        } catch { /* Manual sharing always works without audio. */ }
    }

    play(type) {
        const patterns={armed:12,departure:18,impact:15,verified:[12,38,14],failed:28};
        if (this.p.haptic && patterns[type]) {
            try { navigator.vibrate?.(patterns[type]); } catch { /* Device policy */ }
        }
        const fx={armed:[410,480,0.045],departure:[220,960,0.14],arrival:[810,360,0.11],
            impact:[150,62,0.09],verified:[580,960,0.12],failed:[300,130,0.12]}[type];
        const a=this.context;
        if (!this.p.sound || !fx || a?.state!=="running") return;
        try {
            const t=a.currentTime, [from,to,length]=fx;
            const gain=a.createGain(), oscillator=a.createOscillator();
            oscillator.frequency.setValueAtTime(from,t);
            oscillator.frequency.exponentialRampToValueAtTime(to,t+length);
            gain.gain.setValueAtTime(0.0001,t);
            gain.gain.exponentialRampToValueAtTime(0.034,t+0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001,t+length);
            oscillator.connect(gain).connect(a.destination);
            oscillator.onended=()=>{oscillator.disconnect(); gain.disconnect();};
            oscillator.start(t);
            oscillator.stop(t+length);
        } catch { /* Audio is optional. */ }
    }

    close() {
        clearTimeout(this.release);
        this.context?.close().catch(()=>{});
        this.context=null;
        if (this.p.haptic) {
            try { navigator.vibrate?.(0); } catch { /* Device policy */ }
        }
    }
}
