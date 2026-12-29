import { formatSize, metadata, summary } from "./selection.mjs";

const picker = document.querySelector("#picker");
const browse = document.querySelector("#browse");
const drop = document.querySelector("#drop-zone");
const list = document.querySelector("#files");
const template = document.querySelector("#file-template");
const clear = document.querySelector("#clear");
const notice = document.querySelector("#notice");
const selected = [];
let hideNotice;

function refresh() {
    document.querySelector("#summary").textContent = summary(selected);
    document.querySelector("#no-files").hidden = selected.length > 0;
    clear.disabled = selected.length === 0;
}

function announce(message) {
    window.clearTimeout(hideNotice);
    notice.textContent = message;
    hideNotice = window.setTimeout(() => { notice.textContent = ""; }, 3500);
}

function addFiles(files) {
    const fragment = document.createDocumentFragment();
    for (const file of files) {
        const item = metadata(file);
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

function reset() {
    selected.length = 0;
    list.replaceChildren();
    picker.value = "";
    refresh();
}

browse.addEventListener("click", () => picker.click());
picker.addEventListener("change", () => {
    addFiles(picker.files);
    picker.value = "";
});
clear.addEventListener("click", () => {
    reset();
    browse.focus();
    announce("Selection cleared.");
});
window.addEventListener("pagehide", reset);

// Avoid opening dropped files in the browser when a drop misses the target.
window.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    const inside = drop.contains(event.target);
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
