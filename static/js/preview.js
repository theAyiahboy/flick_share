const menu = document.getElementById("scene");
const scenes = document.querySelectorAll("[data-scene]");

function showScene() {
    const state = location.hash.slice(1);
    menu.value = Array.from(scenes).some((item) => item.dataset.scene === state) ? state : "pairing";
    for (const section of scenes) {
        section.hidden = section.dataset.scene !== menu.value;
    }
    document.getElementById("scene-heading").textContent = menu.selectedOptions[0].textContent;
}

function step(delta) {
    const options = menu.options;
    location.hash = options[(menu.selectedIndex + delta + options.length) % options.length].value;
}

menu.addEventListener("change", () => { location.hash = menu.value; });
document.getElementById("previous").addEventListener("click", () => step(-1));
document.getElementById("next").addEventListener("click", () => step(1));
window.addEventListener("hashchange", showScene);
showScene();
