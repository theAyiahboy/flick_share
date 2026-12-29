const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");

const css = readFileSync(join(__dirname, "../static/css/app.css"), "utf8");

test("the build resolves Tailwind directives", () => {
  assert.doesNotMatch(css, /@(import|source|tailwind)\b/);
});

test("the build scans the layout, shared header and responsive page", () => {
  for (const selector of [".sr-only", ".tracking-tight", ".md\\:grid-cols-2"]) {
    assert.ok(css.includes(selector), "Missing CSS for " + selector);
  }
});
