import { Transfer } from "./transfer.mjs";
import { throwView } from "./throw-ui.mjs";
import { capacity, manifest, validFiles } from "./file-wire.mjs";
import { formatSize, summary } from "./selection.mjs";

const titles = {
    PREPARING: "Preparing file", VERIFYING: "Verifying SHA-256", WAIT_VERIFIED: "Waiting for verification",
    WAIT_ACK: "Waiting for confirmation", WAIT_COMPLETE: "Confirming receipt",
    COMPLETED: "Transfer verified", FAILED: "Transfer failed", INTERRUPTED: "Transfer interrupted",
    CANCELLED: "Transfer cancelled", REJECTED: "Offer declined",
};
const failures = {
    integrity: "The size or SHA-256 did not match.", timeout: "Time ran out.",
    limit: "The batch exceeds the receiver’s limits.", busy: "The receiver still has a batch open.",
    invalid: "Unexpected transfer data.", io: "Reading, sending or reconstructing a file failed.",
};
const speed = value => value == null ? "—" : (value / 1e6).toFixed(2) + " MB/s";
const duration = value => value == null ? "—" : value < 1 ? Math.round(value * 1000) + " ms" :
    value < 60 ? value.toFixed(1) + " s" : Math.floor(value / 60) + " min " + Math.floor(value % 60) + " s";

export function transferView() {
    const root = document.getElementById("transfer");
    const el = name => document.getElementById("tx-" + name);
    const notify = detail => document.dispatchEvent(new CustomEvent("flick:transfer", { detail }));
    const engine = new Transfer(capacity(navigator), render, notify);
    const presentation = throwView(engine);
    const meter = document.createElement("progress");
    meter.max = 100;
    meter.setAttribute("aria-label", "Receiver-confirmed transfer progress");
    el("meter").append(meter);
    let sources = [], previous, draft;
    let pickerReady = false, locked = true, selectionSession;
    const urls = new Map();
    const requested = new WeakSet();

    function write(name, value) {
        if (el(name).textContent !== value) el(name).textContent = value;
    }

    function clear() {
        for (const url of urls.values()) URL.revokeObjectURL(url);
        urls.clear();
        el("copies")?.replaceChildren();
        if (el("retry")) el("retry").hidden = true;
        el("files").replaceChildren();
        write("save", "");
    }

    function download(item, automatic = false) {
        try {
            const anchor = document.createElement("a");
            if (!("download" in anchor)) throw new Error();
            if (!urls.has(item)) urls.set(item, URL.createObjectURL(item.blob));
            anchor.href = urls.get(item);
            anchor.download = item.name;
            anchor.rel = "noopener";
            anchor.hidden = true;
            document.body.append(anchor);
            try { anchor.click(); } finally { anchor.remove(); }
            write("save", automatic ? "Sent to your browser for saving. Check Downloads." :
                "Download requested. Check your browser’s Downloads or Files.");
        } catch {
            write("save", "Download unavailable. Check browser permissions and storage, then try again.");
        }
    }

    function rows(j) {
        if (j !== previous) {
            if (j?.automatic && !j.sender && j.session === previous?.session) {
                el("files").replaceChildren();
            } else clear();
            previous = j;
            for (const item of j?.items ?? []) {
                const row = document.createElement("li");
                const name = document.createElement("bdi");
                name.textContent = item.name;
                const info = document.createElement("p");
                info.className = "small tabular-nums";
                row.append(name, info);
                el("files").append(row);
            }
        }
        j?.items.forEach((item, i) => {
            const row = el("files").children[i];
            if (engine.active && j.metrics && j.index === i) row.setAttribute("aria-current", "step");
            else row.removeAttribute("aria-current");
            row.children[1].textContent =
                (j.metrics ? formatSize(item.bytes) + " / " : "") + formatSize(item.size) + " · " + item.status;
            if (!j.automatic && !j.metrics) row.children[1].textContent += " · " + item.type;
            if (!engine.active && item.status === "Verified" && item.blob && !requested.has(item)) {
                requested.add(item);
                const button = document.createElement("button");
                button.className = "button secondary";
                button.type = "button";
                button.textContent = "Download";
                button.setAttribute("aria-label", "Download " + item.name);
                button.addEventListener("click", () => download(item));
                if (j.automatic && j.state === "COMPLETED" && el("copies")) {
                    button.textContent = "Save " + item.name;
                    el("copies").append(button);
                    el("retry").hidden = false;
                    download(item, true);
                } else row.append(button);
            }
        });
    }

    function metrics(j) {
        el("progress").hidden = !j?.stats;
        if (!j?.stats) return;
        const s = j.stats;
        meter.value = s.percent;
        write("percent", s.percent + "%");
        write("received", formatSize(j.confirmed) + " / " + formatSize(j.total) + " received");
        write("rate", engine.active ? speed(s.rate) : "—");
        write("average", speed(s.average));
        write("duration", duration(s.elapsed));
        write("eta", engine.active ? duration(s.eta) : "—");
        write("count", j.verified + " of " + j.items.length + " verified · " + formatSize(s.remaining) + " remaining" +
            (engine.active ? " · File " + (j.index + 1) : ""));
        write("details", (j.sender ? formatSize(j.read) + " read · " + formatSize(j.queued) + " queued · " : "") +
            formatSize(j.reconstructed) + " reconstructed");
    }

    function render() {
        const j = engine.job;
        const sender = j?.sender ?? engine.link?.sender;
        const ready = engine.online;
        const active = engine.active;
        const pending = j?.state === "OFFER_PENDING";
        const approved = j?.state === "READY_TO_THROW";
        const hasDownloads = j?.items.some(item => item.blob) && !active;
        // Pairing alone isn't enough. Wait for the receiver's limits on the open channel.
        const connected = !!(ready && engine.link.sender && engine.peer);
        const newSession = connected && selectionSession !== engine.link.session;
        if (connected) selectionSession = engine.link.session;
        const finished = j?.sender && !active && (j.automatic || j.state === "COMPLETED");
        const clearSelection = sources.length > 0 && (newSession || finished);
        if (clearSelection) sources = [];
        const disabled = !connected || active;
        if (connected !== pickerReady || disabled !== locked || clearSelection) {
            pickerReady = connected;
            locked = disabled;
            document.dispatchEvent(new CustomEvent("flick:picker", {
                detail: { connected, locked, clear: clearSelection },
            }));
        }
        const incoming = j !== previous && pending && !sender && !j.automatic;
        const automatic = sender ? engine.peer?.automatic != null : !!engine.allowance;
        rows(j);
        if (sender && ready && automatic && !j && sources.length && sources.length <= engine.peer.automatic &&
            engine.available && validFiles(manifest(sources),engine.available)) {
            if (draft?.sources !== sources || draft.link !== engine.link) {
                const items = manifest(sources);
                draft = { draft:true, id:Symbol(), link:engine.link, sources, items, sender:true,
                    total:items.reduce((sum,file)=>sum+file.size,0) };
            }
        } else draft = null;
        presentation.render(draft ?? j);
        root.hidden = sender ? !connected : !j && !ready;
        root.dataset.state = j?.state ?? (sources.length ? "FILES_SELECTED" : "IDLE");
        if (root.hidden) return;
        write("role", sender ? "To" : "From");
        write("peer", j?.name ?? engine.link.name);
        const idle = sender ? "Ready to send" : "Ready to receive";
        const moving = sender ? "Sending files" : "Receiving files";
        const offer = sender ? "Waiting for acceptance" : "Incoming files";
        const title = draft ? "Ready to send" : approved ? (sender ? "Ready to send" : "Ready to catch") :
            j?.state === "LAUNCHING" ? "Launching" : pending ? offer : titles[j?.state] ?? (active ? moving : idle);
        write("title", pending && automatic ? "Getting ready…" : title);
        write("summary", j ? summary(j.items) : sender ? summary(sources) : "Connected");
        let info = sender ? "Choose files above. The receiver will see names, types and sizes for review."
            : "You’ll see the sender’s offer here. Each batch needs your approval.";
        if (pending) info = sender ? "The receiver has one minute to decide. No file bytes sent yet."
            : "Check the sender, names and sizes. Accept within one minute only if you trust this sender.";
        else if (approved) info = "Offer accepted for two minutes. Keep both pages visible. You can still cancel.";
        else if (active) info = "Keep both pages visible. Progress reflects bytes received at the destination.";
        else if (j?.state === "COMPLETED") info = "Every file matched its size and SHA-256. Saving is a separate step.";
        else if (j) info = (failures[j.reason] ?? "This batch stopped.") + " Start again with a new offer.";
        if (automatic && !j) info = sender ? (draft ? "" : "Choose files to send.") :
            "Files from this device will download automatically. Keep this page open.";
        if (j?.automatic && active) info = "Keep both pages open.";
        if (j?.state === "COMPLETED") info = sender ? "Delivered." : "All files verified.";
        if (hasDownloads && !j.automatic) info += " Download before clearing. Only open files you trust.";
        if (!ready) info += " Wait for a connection before trying again.";
        write("info", info);
        metrics(j);
        const limit = sender ? engine.available : engine.limit;
        let note = "Up to 10 files · " + formatSize(limit || engine.limit) + " per file and batch · Names up to 200 UTF-8 bytes.";
        let valid = false;
        if (sender && ready && !active) {
            if (!engine.peer) note = "Checking the receiver’s limits…";
            else if (!limit) note = "Ask the receiver to download the files and choose Receive Again.";
            else if (sources.length) {
                valid = validFiles(manifest(sources), limit);
                if (!valid) note = "Reduce the selection or shorten file names. " + note;
            }
        }
        if (automatic) {
            const left = sender ? engine.peer.automatic : engine.allowance.count;
            const bytes = sender ? limit : engine.allowance.bytes;
            note = !left || !bytes ? (sender ? "The receiver needs to make room for more files." :
                "Check Downloads, then choose Receive more to clear the copies here.") :
                sender && !active && sources.length && !draft && !j ?
                "Choose up to " + left + " files within " + formatSize(bytes) + ". Check the file names." : "";
        }
        write("limit", note);
        el("send").hidden = !sender || active || automatic || !sources.length;
        el("send").disabled = !valid;
        el("accept").hidden = el("reject").hidden = !pending || sender || automatic;
        el("cancel").hidden = !active || (pending && !sender) || j.state === "WAIT_ACK";
        el("again").hidden = sender || active || !j;
        if (automatic && !sender) {
            el("again").hidden = active || !j || (engine.allowance.bytes > 0 && engine.allowance.count === 10);
            write("again","Receive more");
        } else write("again","Receive Again");
        if (incoming) el("title").focus();
    }

    document.addEventListener("flick:selection", event => {
        if (locked && event.detail.length) return;
        if (engine.active) engine.cancel();
        sources = event.detail;
        if (engine.job?.sender) engine.reset();
        else render();
        notify({ type: "selected", count: sources.length });
    });
    el("send").addEventListener("click", () => {
        if (!locked && sources.length && engine.peer?.automatic == null) engine.offer(sources);
    });
    el("accept").addEventListener("click", () => engine.decide(true));
    el("reject").addEventListener("click", () => engine.decide(false));
    el("cancel").addEventListener("click", () => engine.cancel());
    el("again").addEventListener("click", () => {
        if (engine.allowance && urls.size &&
            !window.confirm("Clear the copies here and allow up to 10 more files from this device? Check Downloads first.")) return;
        engine.reset();
    });
    window.addEventListener("pagehide", () => {
        engine.disconnect();
        engine.reset();
        sources = [];
        clear();
    });
    return engine;
}
