// Decode locally, one frame at a time. Camera pixels never leave the browser.
importScripts("../vendor/jsqr/jsQR.js");

self.onmessage = ({ data: { pixels, width, height } }) => {
    const result = self.jsQR(pixels, width, height, { inversionAttempts: "dontInvert" });
    self.postMessage(result?.data ?? null);
};
