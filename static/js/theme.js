// Run before the stylesheet so a saved choice takes effect before first paint.
(() => {
    const key = "flick-share.theme";
    const root = document.documentElement;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function apply(value) {
        const mode = ["light", "dark"].includes(value) ? value : "system";
        root.dataset.theme = mode;
        root.dataset.mode = mode === "system" ? (system.matches ? "dark" : "light") : mode;
        for (const radio of document.querySelectorAll("[data-theme-group] input")) {
            radio.checked = radio.value === mode;
        }
    }

    try {
        apply(localStorage.getItem(key));
    } catch {
        apply("system");
    }
    document.addEventListener("DOMContentLoaded", () => apply(root.dataset.theme));
    system.addEventListener("change", () => {
        if (root.dataset.theme === "system") apply("system");
    });
    document.addEventListener("change", (event) => {
        if (!event.target.matches("[data-theme-group] input")) return;
        apply(event.target.value);
        let message = "Theme saved on this browser.";
        try {
            localStorage.setItem(key, root.dataset.theme);
        } catch {
            message = "Storage is unavailable. Theme applies to this page only.";
        }
        for (const note of document.querySelectorAll("[data-theme-note]")) {
            note.textContent = message;
        }
    });
    window.addEventListener("storage", (event) => {
        if (event.key === key || event.key === null) apply(event.newValue);
    });
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) {
            try { apply(localStorage.getItem(key)); } catch { apply(root.dataset.theme); }
        }
    });
})();
