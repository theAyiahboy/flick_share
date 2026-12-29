const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const selection = import("../static/js/selection.mjs");
const theme = readFileSync(join(__dirname, "../static/js/theme.js"), "utf8");

test("file sizes use decimal units and include empty files", async () => {
  const { formatSize } = await selection;
  assert.deepEqual([0, 999, 1000, 1250000, 1000000000].map(formatSize),
    ["0 B", "999 B", "1 KB", "1.25 MB", "1 GB"]);
});

test("selection totals sum raw sizes before formatting", async () => {
  const { summary } = await selection;
  assert.equal(summary([]), "0 files · 0 B");
  assert.equal(summary([{size: 0}]), "1 file · 0 B");
  assert.equal(summary([{size: 700}, {size: 850}]), "2 files · 1.55 KB");
});

test("selection metadata never retains the underlying file", async () => {
  const { metadata } = await selection;
  const file = { name: "field.jpg", size: 3, type: "image/jpeg",
    get data() { throw Error("content accessed"); } };
  assert.deepEqual(metadata(file), {name: "field.jpg", size: 3, type: "image/jpeg", icon: "picture"});
});

test("untrusted names remain text and type icons are allowlisted", async () => {
  const { metadata } = await selection;
  const item = metadata({ name: "<img>\u202e.exe", type: "", size: 0 });
  assert.equal(item.name, "<img>.exe");
  assert.equal(item.type, "Unknown type");
  assert.equal(metadata({ name: " ", type: "__proto__/a", size: 0 }).icon, "file");
});

// Run the same pre-paint script with controlled storage and media query events.
function page(saved, denied = false) {
  const root = {dataset: {}};
  const events = {};
  const listen = (name, handler) => { events[name] = handler; };
  const media = {matches: true, addEventListener: listen};
  const note = {};
  const writes = [];
  const check = () => { if (denied) throw Error("storage disabled"); };
  vm.runInNewContext(theme, {
    document: {documentElement: root, addEventListener: listen,
      querySelectorAll: (s) => s === "[data-theme-note]" ? [note] : []},
    window: {matchMedia: () => ({get matches() {return media.matches;},
      addEventListener: (_, listener) => {events.system = listener;}}), addEventListener: listen},
    localStorage: {getItem() {check(); return saved;},
      setItem(key, value) {check(); writes.push([key, value]);}},
  });
  events.DOMContentLoaded();
  return {root, media, events, writes, note,
    choose: (value) => events.change({target: {matches: () => true, value}})};
}

test("saved theme wins over OS changes and persists only the chosen theme", () => {
  const p = page("light");
  assert.equal(p.root.dataset.mode, "light");
  p.choose("dark");
  p.media.matches = false;
  p.events.system();
  assert.equal(p.root.dataset.mode, "dark");
  assert.deepEqual(p.writes, [["flick-share.theme", "dark"]]);
});

test("unknown stored value falls back to system and tracks OS changes", () => {
  const p = page("bad");
  assert.equal(p.root.dataset.mode, "dark");
  p.media.matches = false;
  p.events.system();
  assert.equal(p.root.dataset.mode, "light");
  assert.equal(p.writes.length, 0);
});

test("storage denial still permits a page-local choice", () => {
  const p = page(null, true);
  p.choose("light");
  assert.equal(p.root.dataset.mode, "light");
  assert.match(p.note.textContent, /unavailable/);
});

test("theme changes from another tab synchronize without a write loop", () => {
  const p = page("dark");
  p.events.storage({key: "flick-share.theme", newValue: "light"});
  assert.equal(p.root.dataset.mode, "light");
  p.events.storage({key: null, newValue: null});
  assert.equal(p.root.dataset.theme, "system");
  assert.equal(p.writes.length, 0);
});
