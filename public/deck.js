// "My cards" as a deck you flick through: swipe the top card, tap one behind it, or use the arrows.
// Without this script the cards are a plain grid, and "See all" goes back to it.

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const BEHIND = 3; // how many peek out from under the top card
const FLICK = 56; // pixels of sideways drag that count as a swipe

const deck = document.querySelector(".home-cards .deck");
if (deck && deck.children.length > 1) stack(deck);

function stack(deck) {
  const cards = [...deck.children];
  const total = cards.length;
  let top = 0;
  let stacked = true;
  let drag = null;
  let swiped = false;

  const button = (text, label, run) => {
    const made = document.createElement("button");
    made.type = "button";
    made.className = "quiet";
    made.textContent = text;
    if (label) made.setAttribute("aria-label", label);
    made.addEventListener("click", run);
    return made;
  };
  const count = document.createElement("p");
  count.setAttribute("aria-live", "polite");
  const previous = button("‹", "Previous card", () => turn(-1));
  const next = button("›", "Next card", () => turn(1));
  const all = button("See all", null, () => {
    stacked = !stacked;
    all.textContent = stacked ? "See all" : "Stack them";
    lay();
  });
  const controls = document.createElement("div");
  controls.className = "deck-controls";
  controls.append(previous, count, next, all);
  deck.after(controls);

  /** Where each card sits, counting from the top one. */
  const depth = (index) => (index - top + total) % total;

  function lay() {
    deck.classList.toggle("stacked", stacked);
    previous.hidden = next.hidden = count.hidden = !stacked;
    cards.forEach((card, index) => {
      const at = depth(index);
      card.style.setProperty("--at", Math.min(at, BEHIND));
      card.style.zIndex = stacked ? total - at : "";
      card.classList.toggle("buried", stacked && at > BEHIND);
      const hidden = stacked && at !== 0;
      card.tabIndex = hidden ? -1 : 0;
      card.toggleAttribute("aria-hidden", hidden);
    });
    const title = cards[top].querySelector(".card-title")?.textContent ?? "Card";
    count.innerHTML = "";
    count.append(`${top + 1} of ${total}`);
    count.setAttribute("aria-label", `${title}, ${top + 1} of ${total}`);
  }

  /** How a card sits at a depth. Matches .deck.stacked .card-link in styles.css. */
  const resting = (at) => ({
    transform: `translateX(calc(${at} * var(--step))) rotate(${at * 4}deg) scale(${1 - at * 0.06})`,
    filter: `brightness(${1 - at * 0.17})`,
  });

  /**
   * Sends the top card to the bottom: it slides clear of the deck, drops behind it and tucks in
   * underneath. Going back plays the same move in reverse, drawing the card out from the bottom.
   */
  function sweep(card, way, from, forward) {
    if (calm) return;
    const over = total + 1;
    const clear = way > 0 ? 150 : -112; // further to the right, where the other cards fan out
    const out = { transform: `translate(${clear}%, 4%) rotate(${way * 14}deg) scale(0.96)`, filter: "brightness(1)" };
    const under = { transform: `translate(${clear * 0.9}%, 11%) rotate(${way * 9}deg) scale(0.84)`, filter: "brightness(0.55)" };
    const bottom = resting(Math.min(total - 1, BEHIND));
    card.animate(
      [
        { ...resting(0), translate: `${from}px 0`, rotate: `${from / 22}deg`, zIndex: over, opacity: 1 },
        { ...out, translate: "0 0", rotate: "0deg", zIndex: over, opacity: 1, offset: 0.4 },
        { zIndex: over, offset: 0.48 },
        { zIndex: 1, offset: 0.49 }, // it's clear of the others here, so the swap doesn't show
        { ...under, zIndex: 1, opacity: 1, offset: 0.58 },
        { ...bottom, translate: "0 0", rotate: "0deg", zIndex: 1, opacity: 1 },
      ],
      { duration: 850, easing: "cubic-bezier(0.45, 0.05, 0.35, 1)", direction: forward ? "normal" : "reverse" },
    );
  }

  function turn(by, way = -by, from = 0) {
    const leaving = cards[top];
    top = (top + by + total) % total;
    lay();
    if (by > 0) sweep(leaving, way, from, true);
    else sweep(cards[top], way, from, false);
  }

  function follow(x) {
    drag.card.style.translate = `${x}px 0`;
    drag.card.style.rotate = `${x / 22}deg`;
  }

  function letGo(commit) {
    if (!drag) return;
    const { card, dx } = drag;
    drag = null;
    card.classList.remove("dragging");
    card.style.translate = card.style.rotate = "";
    // Either way round, the card you threw goes to the bottom, in the direction you threw it.
    if (commit && Math.abs(dx) > FLICK) turn(1, Math.sign(dx), dx);
  }

  deck.addEventListener("pointerdown", (event) => {
    swiped = false;
    const card = event.target.closest(".card-link");
    if (!stacked || card !== cards[top] || event.button !== 0) return;
    drag = { card, x: event.clientX, dx: 0 };
  });

  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    drag.dx = event.clientX - drag.x;
    if (Math.abs(drag.dx) > 8) {
      swiped = true;
      drag.card.classList.add("dragging");
    }
    if (swiped) follow(drag.dx);
  });
  window.addEventListener("pointerup", () => letGo(true));
  window.addEventListener("pointercancel", () => letGo(false));

  // A swipe isn't a tap, and tapping a card behind brings it up instead of opening it.
  deck.addEventListener("click", (event) => {
    const card = event.target.closest(".card-link");
    if (!card || !stacked) return;
    if (swiped) event.preventDefault();
    else if (card !== cards[top]) {
      event.preventDefault();
      turn(depth(cards.indexOf(card)));
    }
  });

  for (const part of [deck, controls]) {
    part.addEventListener("keydown", (event) => {
      if (!stacked || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      turn(event.key === "ArrowRight" ? 1 : -1);
      if (part === deck) cards[top].focus();
    });
  }

  // Deal them out from one pile.
  lay();
  if (!calm) {
    deck.classList.add("dealing");
    requestAnimationFrame(() => requestAnimationFrame(() => deck.classList.remove("dealing")));
  }
}
