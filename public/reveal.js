// Opening a reward: the gift pops, each thing inside arrives in turn, and it snows confetti.
// Without JavaScript the same forms still work; they just go straight back to the collection.

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function flurry(into) {
  const colours = ["#f3dc9a", "#2de2d0", "#d6409f", "#8f7bff", "#ffffff"];
  for (let i = 0; i < 70; i++) {
    const piece = element("i", "flurry");
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colours[i % colours.length];
    piece.style.animationDuration = `${1.8 + Math.random() * 2}s`;
    piece.style.animationDelay = `${Math.random() * 0.8}s`;
    piece.addEventListener("animationend", () => piece.remove());
    into.append(piece);
  }
}

function show(reward, { rank, rankAt }) {
  const dialog = element("dialog", "reveal");
  const add = (node) => {
    node.style.animationDelay = `${dialog.children.length * 0.35}s`;
    dialog.append(node);
  };

  if (reward.xp) add(element("p", "big-number", `+${reward.xp} XP`));
  if (reward.levelUp) add(element("h2", "", `Level ${reward.levelUp}!`));
  if (rank && reward.levelUp >= Number(rankAt)) add(element("p", "rank-up", `${rank} rank unlocked!`));
  for (const title of reward.checkpoints) add(element("p", "", `Checkpoint reached: ${title}`));
  for (const card of reward.cards) {
    const holder = element("div");
    holder.append(element("h2", "", `You're a ${card.title}!`));
    holder.insertAdjacentHTML("beforeend", card.html); // built and escaped by the server
    add(holder);
  }
  for (const title of reward.sets) add(element("p", "rank-up", `Set complete: ${title}!`));
  for (const award of reward.awards) add(element("p", "", `New award: ${award}`));
  if (reward.extra) {
    const { kind, name } = reward.extra;
    add(element("p", "", kind === "note" ? `A note for you: “${name}”` : `Surprise! A ${name} ${kind}.`));
  }
  const done = element("button", "", "Keep going");
  done.addEventListener("click", () => dialog.close());
  add(done);

  dialog.addEventListener("close", () => location.reload());
  document.body.append(dialog);
  dialog.showModal();
  if (!calm) flurry(dialog);
}

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form.matches("form[data-reward]")) return;
  event.preventDefault();
  form.querySelector("button").disabled = true;
  try {
    const response = await fetch(form.action, { method: "POST", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error();
    show(await response.json(), form.dataset);
  } catch {
    location.reload();
  }
});

for (const button of document.querySelectorAll("[data-copy]")) {
  if (!navigator.clipboard) break;
  button.hidden = false;
  button.addEventListener("click", async () => {
    await navigator.clipboard.writeText(new URL(button.dataset.copy, location.origin).href);
    button.textContent = "Link copied";
  });
}
