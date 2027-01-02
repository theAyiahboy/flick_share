const { copyFileSync, mkdirSync, writeFileSync } = require("node:fs");
const { join, dirname } = require("node:path");

// Serve the pinned browser build and its license without exposing node_modules.
const target = join(__dirname, "..", "static", "vendor", "jsqr");
const decoder = require.resolve("jsqr");
mkdirSync(target, { recursive: true });
copyFileSync(decoder, join(target, "jsQR.js"));
copyFileSync(join(dirname(decoder), "..", "LICENSE"), join(target, "LICENSE"));

// Serve only the ESM dependency graph used by the browser's SHA-256 implementation.
const hashes = dirname(require.resolve("@noble/hashes/sha2.js"));
const destination = join(__dirname, "..", "static", "vendor", "hashes");
mkdirSync(destination, { recursive: true });
writeFileSync(join(destination, "package.json"), JSON.stringify({ type: "module" }));
for (const file of ["sha2.js", "_md.js", "_u64.js", "utils.js", "LICENSE"]) {
    copyFileSync(join(hashes, file), join(destination, file));
}
