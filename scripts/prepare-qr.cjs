const { copyFileSync, mkdirSync } = require("node:fs");
const { join, dirname } = require("node:path");

// Serve the pinned browser build and its license without exposing node_modules.
const target = join(__dirname, "..", "static", "vendor", "jsqr");
const decoder = require.resolve("jsqr");
mkdirSync(target, { recursive: true });
copyFileSync(decoder, join(target, "jsQR.js"));
copyFileSync(join(dirname(decoder), "..", "LICENSE"), join(target, "LICENSE"));
