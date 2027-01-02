import { exact, idPattern, messageId } from "./control.mjs";

export const edges = ["up", "left", "right", "down"];
export const opposite = { up: "down", down: "up", left: "right", right: "left" };
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const kinds = ["image", "video", "pdf", "word", "audio", "archive", "file", "bundle"];
export function kindOf(items) {
    if (items.length > 1) return "bundle";
    const { name, type } = items[0];
    const media = type.split("/")[0];
    if (["image","video","audio"].includes(media)) return media;
    if (/\.pdf$/i.test(name)) return "pdf";
    if (/\.docx?$/i.test(name)) return "word";
    if (/\.(zip|7z|tar|gz|rar)$/i.test(name)) return "archive";
    return "file";
}

const integer = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const uuid = id => typeof id === "string" && idPattern.test(id);
export function validFlight(p) {
    if (!uuid(p.id) || !uuid(p.flight)) return false;
    const keys = ["op", "id", "flight"];
    if (p.op === "THROW_ACK") return exact(p, keys);
    if (p.op === "FLIGHT") return exact(p, [...keys,"elapsed"]) && integer(p.elapsed, 5000);
    return p.op === "THROW" && exact(p, [...keys,"direction","power","speed","spin","kind","count","profile","rtt"]) &&
        edges.includes(p.direction) && integer(p.power,100) && integer(p.speed,100) && [1,-1].includes(p.spin) &&
        kinds.includes(p.kind) && integer(p.count,10) && p.count > 0 &&
        ["full","soft","still"].includes(p.profile) && integer(p.rtt,1000);
}

export function cue(job, intent, latency) {
    const scalar = value => Math.round(clamp(Number.isFinite(value) ? value : 0.55,0,1)*100);
    return {
        op: "THROW", id: job.id, flight: messageId(), count: job.items.length, kind: kindOf(job.items),
        direction: edges.includes(intent.direction) ? intent.direction : "up",
        power: scalar(intent.power), speed: scalar(intent.speed),
        spin: intent.direction === "left" ? -1 : intent.direction === "right" ? 1 : intent.spin === -1 ? -1 : 1,
        profile: ["soft","still"].includes(intent.profile) ? intent.profile : "full",
        rtt: Math.round(clamp(Number.isFinite(latency) ? latency : 0,0,1000)),
    };
}

// Shared timing for departure and arrival. All measurements are local intervals.
export function duration(c) {
    const mass = c.kind === "bundle" ? 32 : c.kind === "video" ? 16 : 0;
    return { out: Math.round(360 - c.speed * 0.98 + mass), in: Math.round(513 - c.speed * 0.58 + mass) };
}

export function arrivalPlan(c, elapsed, sinceCue) {
    const {out, in:landing} = duration(c);
    const transit = Math.min(120, (elapsed + c.rtt) / 4);
    const age = Math.max(sinceCue, elapsed) + transit;
    const delay = out + 32 - age;
    return { delay: Math.max(0,delay), late: Math.max(0,-delay),
        shorten: Math.min(landing * 0.32, Math.max(0,-delay)), skip: delay < -landing };
}

// Pose in fractions of the distance between the resting point and the viewport edge.
export function pose(c, entry, t) {
    const u = clamp(t,0,1);
    const strength = c.power/100;
    const lean = c.spin * (10 + 16*strength);
    const lift = c.profile === "soft" ? 0.45 : 1;
    if (!entry) {
        const k = clamp((u-0.18)/0.82,0,1);
        const wind = Math.sin(Math.min(1,u/0.36)*Math.PI);
        return {
            travel: k*k*(0.8+0.2*k) - wind*0.028,
            arc: -lift*45*Math.sin(k*Math.PI), angle: lean*(k*k - wind*0.16),
            tilt: lift*(k*22 - wind*6), scale: 1+0.08*Math.sin(k*Math.PI)-wind*0.035,
            shadow: 1 - 0.65*k, impact: 0,
        };
    }
    // First part is a decelerating glide. Then a damped spring settles at rest.
    const glide = Math.min(1,u/0.57);
    const settle = Math.max(0,(u-0.57)/0.43);
    const wave = Math.exp(-4.8*settle)*Math.sin(10*settle)*(1-settle);
    const z = 1-glide;
    return {
        travel: -(0.8*z*z+0.2*z) + 0.055*wave,
        arc: -lift*(Math.sin(glide*Math.PI)*43 + Math.abs(wave)*20),
        angle: lean*(z*z - wave*0.4), tilt: lift*(22*z - 13*wave),
        scale: 1+0.07*z-0.09*wave, shadow: 1-0.55*z + 0.18*wave, impact: settle,
    };
}
