document.addEventListener("click", (event) => {
    const opener = event.target.closest("[data-open]");
    if (opener) {
        const dialog = document.getElementById(opener.dataset.open);
        dialog.showModal();
        dialog.addEventListener("close", () => opener.focus(), { once: true });
    }
    const close = event.target.closest("[data-close]");
    if (close) close.closest("dialog").close();
    if (event.target.matches("dialog")) {
        const bounds = event.target.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) {
            event.target.close();
        }
    }
});

function openHelpTopic() {
    const topic = document.getElementById(location.hash.slice(1));
    if (topic?.matches("details")) {
        topic.open = true;
        topic.querySelector("summary").focus();
    }
}
window.addEventListener("hashchange", openHelpTopic);
openHelpTopic();
