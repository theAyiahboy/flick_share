import { LABEL, messageId } from "./control.mjs";

export function connectionPath(report) {
    let pair;
    for (const stat of report.values()) {
        if (stat.type === "transport" && stat.selectedCandidatePairId) {
            pair = report.get(stat.selectedCandidatePairId);
            break;
        }
        if (stat.type === "candidate-pair" && stat.selected) pair = stat;
    }
    if (!pair || pair.state !== "succeeded") return "Unknown";
    const types = [report.get(pair.localCandidateId)?.candidateType, report.get(pair.remoteCandidateId)?.candidateType];
    if (types.includes("relay")) return "Relayed";
    return types.every(t => ["host", "srflx", "prflx"].includes(t)) ? "Direct" : "Unknown";
}

export class Negotiation {
    constructor(pc, initiator, generation, events) {
        this.pc = pc;
        this.initiator = initiator;
        this.generation = generation;
        this.events = events;
        this.pending = [];
        this.outbox = [];
        this.cursor = 0;
        this.closed = false;
        this.ended = false;
        this.seen = new Set();
        pc.onicecandidate = ({ candidate }) => {
            if (this.closed || this.ended) return;
            if (candidate?.candidate) {
                const { candidate: value, sdpMid, sdpMLineIndex } = candidate;
                this.queue("ICE_CANDIDATE", { candidate: value, sdpMid, sdpMLineIndex });
            } else {
                this.ended = true;
                this.queue("END_OF_CANDIDATES", {});
            }
        };
        pc.ondatachannel = ({ channel }) => {
            if (initiator || this.closed) channel.close();
            else events.channel(channel);
        };
    }

    queue(type, payload, first = false) {
        if (this.closed) return;
        if (this.outbox.length >= 64) return this.events.failure();
        const item = { message_id: messageId(), generation: this.generation, type, payload };
        if (first) this.outbox.unshift(item);
        else this.outbox.push(item);
        this.events.wake();
    }

    async start() {
        if (this.started || this.closed) return;
        this.started = true;
        if (!this.initiator) return;
        this.events.channel(this.pc.createDataChannel(LABEL, { ordered: true, protocol: LABEL }));
        await this.describe("offer");
    }

    async describe(type) {
        const description = await (type === "offer" ? this.pc.createOffer() : this.pc.createAnswer());
        if (this.closed) return;
        await this.pc.setLocalDescription(description);
        if (this.closed) return;
        // Use the original description, without any gathered candidates added later.
        this.queue(type.toUpperCase(), { sdp: description.sdp }, true);
        this.events.change();
    }

    async apply(generation, message) {
        if (this.closed || generation !== this.generation || message.sequence <= this.cursor) return;
        const { kind, payload, message_id: id } = message;
        if (!Number.isSafeInteger(message.sequence) || !id) throw new Error("Invalid signal");
        if (!this.seen.has(id)) {
            if (this.seen.size >= 128) throw new Error("Signal limit");
            if (kind === "OFFER" || kind === "ANSWER") {
                if ((kind === "OFFER") === this.initiator || this.remote) throw new Error("Unexpected description");
                await this.pc.setRemoteDescription({ type: kind.toLowerCase(), sdp: payload.sdp });
                if (this.closed) return;
                this.remote = true;
                for (const candidate of this.pending) {
                    if (this.closed) return;
                    await this.pc.addIceCandidate(candidate);
                }
                this.pending.length = 0;
                if (kind === "OFFER" && !this.closed) await this.describe("answer");
                if (!this.closed) this.events.change();
            } else if (kind === "ICE_CANDIDATE" || kind === "END_OF_CANDIDATES") {
                const candidate = kind === "END_OF_CANDIDATES" ? null : payload;
                if (this.remote) await this.pc.addIceCandidate(candidate);
                else if (this.pending.length < 64) this.pending.push(candidate);
                else throw new Error("Candidate limit");
            } else throw new Error("Unexpected signal");
            this.seen.add(id);
        }
        // A later poll may replay the batch. Advance only after local application.
        this.cursor = message.sequence;
    }

    close() {
        this.closed = true;
        this.outbox.length = this.pending.length = 0;
        this.seen.clear();
        this.pc.onicecandidate = this.pc.ondatachannel = null;
        this.pc.oniceconnectionstatechange = this.pc.onconnectionstatechange = null;
        this.pc.onicegatheringstatechange = this.pc.onsignalingstatechange = null;
        this.pc.close();
    }
}
