// Mobile navigation
const menu = document.querySelector(".mobile");
const nav = document.getElementById("nav");
function toggle(on) {
  menu.setAttribute("aria-expanded", String(on));
  nav.classList.toggle("visible", on);
}
menu.addEventListener("click", () => toggle(!nav.classList.contains("visible")));
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggle(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("visible")) {
    toggle(false);
    menu.focus();
  }
});
document.addEventListener("focusin", (event) => {
  if (!event.target.closest(".mast")) toggle(false);
});

// Category filters on the homepage
const filters = [...document.querySelectorAll("[data-filter]")];
const list = document.querySelector(".collection");
function showFilter(category) {
  if (!list) return;
  list.classList.toggle("filtered", category !== "All");
  filters.forEach((f) => f.setAttribute("aria-pressed", String(f.dataset.filter === category)));
  for (const item of list.children) item.hidden = category !== "All" && item.dataset.group !== category;
  const n = list.querySelectorAll("a:not([hidden])").length;
  document.getElementById("count").textContent = n + " project" + (n === 1 ? "" : "s") + " shown";
}
filters.forEach((f) => f.addEventListener("click", () => showFilter(f.dataset.filter)));
document
  .querySelectorAll('a[href$="#projects"]')
  .forEach((a) => a.addEventListener("click", () => showFilter("All")));

// Email address copy button
let timer;
document.querySelector("#copy").addEventListener("click", async () => {
  const el = document.querySelector(".address"),
    msg = document.querySelector(".copyinfo");
  try {
    await navigator.clipboard.writeText(el.textContent.trim());
    msg.textContent = "Email copied";
  } catch {
    const sel = window.getSelection();
    sel.selectAllChildren(el);
    msg.textContent = "Email selected. Use Copy to save it.";
  }
  clearTimeout(timer);
  timer = setTimeout(() => (msg.textContent = ""), 3200);
});

// Project image viewer
const modal = document.getElementById("lightbox");
const zoomImage = modal.querySelector("img");
for (const b of document.querySelectorAll(".photo")) {
  b.addEventListener("click", () => {
    const pic = b.querySelector("img");
    zoomImage.src = pic.src;
    zoomImage.alt = pic.alt;
    modal.querySelector("p").textContent = b.nextElementSibling.textContent;
    modal.showModal();
    document.body.classList.add("viewing");
  });
}
modal.querySelector(".dismiss").addEventListener("click", () => modal.close());
modal.addEventListener("click", (e) => {
  if (e.target === modal || e.target.closest(".viewer") === e.target) modal.close();
});
modal.addEventListener("close", () => {
  document.body.classList.remove("viewing");
  zoomImage.removeAttribute("src");
});
