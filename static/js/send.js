import { formatSize, metadata, summary } from "./selection.mjs";
import { MAX_FILES } from "./file-wire.mjs";

const picker = document.querySelector("#picker");
const panel = picker.closest("section");
const heading = document.querySelector(".page-title h1");
const setup = document.querySelector("#sender-setup");
const browse = document.querySelector("#browse");
const drop = document.querySelector("#drop-zone");
const list = document.querySelector("#files");
const template = document.querySelector("#file-template");
const clear = document.querySelector("#clear");
const notice = document.querySelector("#notice");
const selected = [];
let hideNotice;
let locked = true;

// A running Wi-Fi server can retain the previous template until it restarts.
// Keep its pairing controls outside the file panel as well.
if (panel.contains(setup)) {
    panel.before(setup);
    setup.className = "panel flow text-center";
    panel.id = "sender-files";
    heading.id = "send-heading";
    heading.parentElement.querySelector("p")?.remove();
    updatePicker({ connected: false, locked: true });
}

function updatePicker(detail) {
    locked = detail.locked;
    panel.hidden = !detail.connected;
    heading.textContent = detail.connected ? "Send files" : "Connect a device";
    document.title = heading.textContent + " · Flick Share";
    // A transfer update must not publish a second selection and erase its receipt.
    if (detail.clear) reset(false);
    picker.disabled = browse.disabled = locked;
    clear.disabled = locked || !selected.length;
    for (const button of list.querySelectorAll("button")) button.disabled = locked;
}

document.addEventListener("flick:picker", event => updatePicker(event.detail));

function refresh(publish = true) {
    document.querySelector("#summary").textContent = summary(selected);
    document.querySelector("#no-files").hidden = selected.length > 0;
    clear.disabled = locked || selected.length === 0;
    if (!publish) return;
    document.dispatchEvent(new CustomEvent("flick:selection", { detail: selected.map(item => item.file) }));
}

function announce(message) {
    window.clearTimeout(hideNotice);
    notice.textContent = message;
    hideNotice = window.setTimeout(() => { notice.textContent = ""; }, 3500);
}

function addFiles(files) {
    if (locked || !files.length) return;
    if (files.length + selected.length > MAX_FILES) return announce("Choose up to 10 files per batch.");
    const fragment = document.createDocumentFragment();
    for (const file of files) {
        const item = { ...metadata(file), file };
        selected.push(item);
        const row = template.content.firstElementChild.cloneNode(true);
        row.querySelector(".file-name").textContent = item.name;
        row.querySelector(".file-detail").textContent = formatSize(item.size) + " · " + item.type;
        const icon = row.querySelector("use");
        icon.setAttribute("href", icon.getAttribute("href").split("#")[0] + "#" + item.icon);
        const remove = row.querySelector("button");
        remove.setAttribute("aria-label", "Remove " + item.name);
        remove.addEventListener("click", () => {
            const next = row.nextElementSibling || row.previousElementSibling;
            selected.splice(selected.indexOf(item), 1);
            row.remove();
            refresh();
            (next?.querySelector("button") || browse).focus();
        });
        fragment.append(row);
    }
    list.append(fragment);
    refresh();
}

function reset(publish = true) {
    selected.length = 0;
    list.replaceChildren();
    picker.value = "";
    refresh(publish);
}

browse.addEventListener("click", () => { if (!locked) picker.click(); });
picker.addEventListener("change", () => {
    addFiles(picker.files);
    picker.value = "";
});
clear.addEventListener("click", () => {
    reset();
    browse.focus();
    announce("Selection cleared.");
});
window.addEventListener("pagehide", () => reset());

// Avoid opening dropped files in the browser when a drop misses the target.
window.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    const inside = !locked && drop.contains(event.target);
    drop.classList.toggle("over", inside);
    event.dataTransfer.dropEffect = inside ? "copy" : "none";
});
window.addEventListener("dragleave", (event) => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove("over");
});
window.addEventListener("drop", (event) => {
    drop.classList.remove("over");
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    if (drop.contains(event.target)) addFiles(event.dataTransfer.files);
});
