const units = ["B", "KB", "MB", "GB", "TB", "PB"];

export function formatSize(bytes) {
    let unit = 0;
    while (bytes >= 1000 && unit < units.length - 1) {
        bytes /= 1000;
        unit++;
    }
    return Number(bytes.toFixed(2)) + " " + units[unit];
}

export function metadata({ name, size, type }) {
    const category = type.split("/")[0];
    const icon = category === "image" ? "picture" : category === "audio" ? "music" : "file";
    // Strip direction overrides from the display name, and isolate text in a bdi.
    const display = name.replace(/[\u202a-\u202e\u2066-\u2069]/g, "");
    return { name: display.trim() ? display : "Unnamed file", size, type: type || "Unknown type", icon };
}

export function summary(items) {
    const bytes = items.reduce((sum, item) => sum + item.size, 0);
    return items.length + (items.length === 1 ? " file" : " files") + " · " + formatSize(bytes);
}
