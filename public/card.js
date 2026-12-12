// Makes the cards feel like objects: they tilt toward your finger or mouse, catch the light, sink
// when pressed, and tick (on phones that can vibrate) when tapped.

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const MAX_TILT = 18;

let held = null;
let from = null;
let dragged = false;

const cardAt = (event) => (calm ? null : event.target.closest?.(".card"));

function tilt(card, event) {
  const box = card.getBoundingClientRect();
  const x = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1);
  const y = Math.min(Math.max((event.clientY - box.top) / box.height, 0), 1);
  card.style.setProperty("--ry", `${(x - 0.5) * 2 * MAX_TILT}deg`);
  card.style.setProperty("--rx", `${(0.5 - y) * 2 * MAX_TILT}deg`);
  card.style.setProperty("--mx", `${x * 100}%`);
  card.style.setProperty("--my", `${y * 100}%`);
  card.classList.add("lit");
}

function rest(card) {
  card.classList.remove("lit", "pressed");
  for (const name of ["--rx", "--ry", "--mx", "--my"]) card.style.removeProperty(name);
}

function release() {
  if (held) rest(held);
  held = null;
}

document.addEventListener("pointerdown", (event) => {
  const card = cardAt(event);
  if (!card) return;
  held = card;
  from = { x: event.clientX, y: event.clientY };
  dragged = false;
  card.classList.remove("struck");
  card.classList.add("pressed");
  tilt(card, event);
});

document.addEventListener("pointermove", (event) => {
  if (held) {
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > 10) dragged = true;
    tilt(held, event);
  } else if (event.pointerType === "mouse") {
    const card = cardAt(event);
    if (card) tilt(card, event);
  }
});

document.addEventListener("pointerup", (event) => {
  if (!held) return;
  if (!dragged) {
    held.classList.add("struck");
    if (event.pointerType === "touch") navigator.vibrate?.(12);
  }
  release();
});

document.addEventListener("pointercancel", release);

document.addEventListener("pointerout", (event) => {
  const card = cardAt(event);
  if (card && card !== held && !card.contains(event.relatedTarget)) rest(card);
});

// Playing with a card shouldn't open it: only a clean tap follows the link.
document.addEventListener(
  "click",
  (event) => {
    if (dragged && event.target.closest(".card-link")) event.preventDefault();
    dragged = false;
  },
  true,
);

document.addEventListener("dragstart", (event) => {
  if (event.target.closest?.(".card-link, .card")) event.preventDefault();
});
