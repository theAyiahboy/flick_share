import { scannedToken } from "./pairing.mjs";

// A small, centered QR can lose its individual squares when a whole photo is scaled down.
export function scanRegion(width, height, live, center, reduced = false) {
    const side = Math.floor(Math.min(width, height) * 0.6);
    const w = center ? side : width;
    const h = center ? side : height;
    const limit = reduced ? 640 : live ? 960 : 1600;
    const scale = Math.min(1, limit / Math.max(w, h));
    return {
        x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h,
        outputWidth: Math.round(w * scale), outputHeight: Math.round(h * scale),
    };
}

export function installScanner(dialog, onInvitation) {
    const canStream = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
    const panel = dialog.querySelector(".scanner");
    const video = panel.querySelector("video");
    const camera = panel.querySelector("input[capture]");
    const gallery = panel.querySelector("input:not([capture])");
    const status = panel.querySelector("#scan-status");
    const start = panel.querySelector("#scan-start");
    const cancel = panel.querySelector("#scan-stop");
    const instead = dialog.querySelector("#scan-instead");
    const guide = panel.querySelector("#scan-guide");
    start.textContent = canStream ? "Start live scan" : "Open camera for one photo";
    guide.textContent = canStream
        ? "Live scan. Center the entire QR code in the preview. It will scan automatically."
        : "Photo mode. Center the whole QR, press the shutter, then tap Use Photo. Scanning starts when you return here.";
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    let stream, worker, timer, hint, deadline, photoURL;
    let generation = 0;
    let usePageDecoder = false;

    function stop(message = "", keepPhoto = false) {
        generation++;
        clearTimeout(timer);
        clearTimeout(hint);
        clearTimeout(deadline);
        worker?.terminate();
        worker = null;
        stream?.getTracks().forEach(track => track.stop());
        stream = null;
        video.srcObject = null;
        video.hidden = true;
        if (photoURL) URL.revokeObjectURL(photoURL);
        photoURL = null;
        if (!keepPhoto) camera.value = gallery.value = "";
        canvas.width = canvas.height = 0;
        panel.classList.remove("busy");
        cancel.hidden = true;
        start.hidden = false;
        status.textContent = message;
        if (message && dialog.open) start.focus();
    }

    function begin(message, keepPhoto = false) {
        stop("", keepPhoto);
        status.textContent = message;
        panel.classList.add("busy");
        start.hidden = true;
        cancel.hidden = false;
        cancel.focus();
        deadline = setTimeout(() => stop("Scan timed out. Try a clearer image or enter the six digits."), 45000);
        return generation;
    }

    // Fallback for browsers that cannot load the local worker. Redraw because
    // posting to a worker transfers ownership of the original pixel buffer.
    async function retryInPage(source, live, run, pass) {
        if (run !== generation) return;
        worker?.terminate();
        worker = null;
        try {
            await import("../vendor/jsqr/jsQR.js");
            if (run !== generation) return;
            usePageDecoder = true;
            decode(source, live, run, pass);
        } catch {
            if (run === generation) stop("Scanner unavailable. Reload Send or use the six-digit code.");
        }
    }

    function decode(source, live, run, pass = 0) {
        if (run !== generation || !dialog.open) return;
        const width = live ? source.videoWidth : source.naturalWidth;
        const height = live ? source.videoHeight : source.naturalHeight;
        const retry = () => { timer = setTimeout(() => decode(video, true, run, 1 - pass), 220); };
        if (live && (!width || !height || source.readyState < 2)) return retry();
        try {
            // A final smaller view can smooth out screen pixels in a close-up photo.
            const region = scanRegion(width, height, live, pass === 1, pass === 2);
            canvas.width = region.outputWidth;
            canvas.height = region.outputHeight;
            context.imageSmoothingQuality = "high";
            context.drawImage(source, region.x, region.y, region.w, region.h, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
            const result = data => {
                if (run !== generation || !dialog.open) return;
                if (data === null && live) return retry();
                if (data === null && pass < 2) return decode(source, false, run, pass + 1);
                const token = scannedToken(data, location.origin);
                if (!token) {
                    stop(data === null ? "No QR found. Move closer, keep all four corners visible and avoid glare."
                        : "Different QR. Create a new invitation at the same Wi-Fi address and port as Send.");
                    return;
                }
                stop();
                onInvitation(token);
            };
            if (usePageDecoder) {
                const found = window.jsQR(pixels, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
                result(found?.data ?? null);
                return;
            }
            try {
                worker ??= new Worker(new URL("./qr-worker.js", import.meta.url));
                worker.onerror = event => {
                    event.preventDefault();
                    retryInPage(source, live, run, pass);
                };
                worker.onmessage = ({ data }) => result(data);
                worker.postMessage({ pixels, width: canvas.width, height: canvas.height }, [pixels.buffer]);
            } catch {
                retryInPage(source, live, run, pass);
            }
        } catch {
            stop("Couldn’t read this image. Try another photo or enter the code.");
        }
    }

    async function scan() {
        if (!dialog.open || panel.hidden || start.hidden) return;
        if (!canStream) {
            status.textContent = "Press the shutter, then confirm the photo to scan.";
            camera.click();
            return;
        }
        const run = begin("Waiting for camera access…");
        try {
            const media = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
                audio: false,
            });
            if (generation !== run || document.hidden || !dialog.open) {
                media.getTracks().forEach(track => track.stop());
                return;
            }
            stream = media;
            video.muted = true;
            video.srcObject = media;
            video.hidden = false;
            await video.play();
            if (generation !== run) return;
            status.textContent = "Scanning live… Center the entire QR code.";
            hint = setTimeout(() => {
                status.textContent = "Still scanning… Move closer, avoid glare and keep all four corners visible.";
            }, 4500);
            decode(video, true, run);
        } catch (error) {
            if (generation !== run) return;
            stop(error.name === "NotAllowedError"
                ? "Camera access was denied. Choose a QR image or use the six-digit code."
                : "Camera unavailable. Choose a QR image or use the six-digit code.");
        }
    }

    function readPhoto(event) {
        const input = event.currentTarget;
        const file = input.files[0];
        if (!file || !dialog.open || panel.hidden || start.hidden) return;
        if (file.size > 25 * 1024 * 1024 || file.type === "image/svg+xml") {
            stop("Choose a camera photo or screenshot smaller than 25 MB.");
            return;
        }
        const run = begin("Photo received. Reading the QR on this device…", true);
        const image = new Image();
        image.onload = () => decode(image, false, run);
        image.onerror = () => {
            if (run === generation) stop("Can’t open this image. Try a JPEG or PNG.");
        };
        try {
            photoURL = URL.createObjectURL(file);
            image.src = photoURL;
        } catch {
            stop("Can’t open this image. Try a JPEG or PNG.");
        }
    }

    function setReady(ready) {
        stop();
        panel.hidden = true;
        dialog.classList.remove("scan-mode");
        instead.hidden = ready;
    }

    function ask() {
        // Discard any previously scanned invitation before the next attempt.
        if (instead.hidden) dialog.querySelector("#manual").click();
        panel.hidden = false;
        dialog.classList.add("scan-mode");
        if (!dialog.open) dialog.showModal();
        start.focus();
    }

    document.querySelector("#scan-open").addEventListener("click", ask);
    instead.addEventListener("click", ask);
    start.addEventListener("click", scan);
    panel.querySelector("#scan-choose").addEventListener("click", () => gallery.click());
    panel.querySelector("#scan-decline").addEventListener("click", () => dialog.querySelector("#manual").click());
    cancel.addEventListener("click", () => { stop(); start.focus(); });
    camera.addEventListener("change", readPhoto);
    camera.addEventListener("cancel", () => stop("No photo selected. Try again or enter the code."));
    gallery.addEventListener("change", readPhoto);
    dialog.addEventListener("close", () => setReady(!dialog.querySelector("#qr-prompt").hidden));
    window.addEventListener("pagehide", () => stop());
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && panel.classList.contains("busy")) stop();
    });
    return { setReady };
}
