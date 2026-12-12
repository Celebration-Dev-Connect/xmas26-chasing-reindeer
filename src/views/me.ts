// The volunteer's own screens.

import { TIER_NAMES } from "../rewards.ts";
import type { CardView, PersonView } from "../view.ts";
import { cardHtml, cardTitle } from "./card.ts";
import { escapeHtml, layout, type Viewer } from "./layout.ts";
import { levelPanel, nextRank, rankLadder } from "./level.ts";
import { setPanels } from "./sets.ts";
import { button, meter, stepList } from "./parts.ts";

const collectedFrames = (view: PersonView) => [...new Set(view.extras.filter((e) => e.kind === "frame").map((e) => e.name))];

function gift(view: PersonView): string {
  const [first] = view.waiting;
  if (first === undefined) return "";
  const count = view.waiting.length;
  // Tells reveal.js when a level-up also reaches a new rank.
  const next = nextRank(view.level);
  const rank = next ? ` data-rank-at="${next.from}" data-rank="${next.name}"` : "";
  return `<form method="post" action="/me/rewards/${first}/open" class="gift" data-reward${rank}>
    <span class="present" aria-hidden="true"></span>
    <div>
      <p><strong>${count === 1 ? "A reward is waiting" : `${count} rewards are waiting`}</strong></p>
      <button type="submit">Open it</button>
    </div>
  </form>`;
}

function checkInPanel(view: PersonView): string {
  const streak = !view.streak
    ? "Start a streak. One week off won't break it."
    : view.streakAtRisk
      ? `${view.streak}-week streak. Check in this week to keep it.`
      : `${view.streak}-week streak. One week off won't break it.`;
  const choice = (kind: "served" | "attended", label: string, done: string) =>
    view.week[kind] ? `<p class="stamp">✓ ${done}</p>` : button("/me/check-in", label, { kind });
  const { name, served, attended } = view.month;
  const month = served && attended
    ? `${name}'s snowflake is yours.`
    : served
      ? `${name}'s snowflake: you've served. Sit in one service to earn it.`
      : attended
        ? `${name}'s snowflake: you've sat in. Serve once to earn it.`
        : `${name}'s snowflake: serve once and sit in once.`;
  return `<section class="panel rhythm">
    <h2>This week</h2>
    <p class="muted">${streak}</p>
    <div class="actions">
      ${choice("served", "I served", "Served")}
      ${choice("attended", "I was in a service", "In a service")}
    </div>
    <p class="muted small">${month}</p>
  </section>`;
}

function snowflakeShelf(view: PersonView): string {
  return view.snowflakes.length
    ? `<ul class="badges flakes">${view.snowflakes.map((m) => `<li>❄ ${escapeHtml(m)}</li>`).join("")}</ul>`
    : `<p class="muted">Serve one Sunday and sit in one in the same month to earn your first.</p>`;
}

export function mePage(view: PersonView, viewer: Viewer, notice?: string): string {
  const cards = view.cards.length
    ? `<div class="deck">${[...view.cards]
        .sort((a, b) => b.tier - a.tier || a.positionName.localeCompare(b.positionName))
        .map((c) => `<a class="card-link" href="/me/positions/${c.positionId}">${cardHtml(c)}</a>`)
        .join("")}</div>`
    : viewer.leader && !view.teams.length
      ? `<p class="panel">You're leading, not training. Build paths and sign people off on <a href="/lead">My team</a>.</p>`
      : `<p class="panel">No training is set up for your positions yet. Your card shows up here as soon as a lead publishes a path.</p>`;
  const next = view.nextStep
    ? `<a class="panel next" href="/me/positions/${view.nextStep.positionId}">
        <span class="muted">Your next step</span>
        <strong>${escapeHtml(view.nextStep.step.title)}</strong>
        <span class="muted">${escapeHtml(cardTitle(view.nextStep.tier, view.nextStep.positionName))}</span>
      </a>`
    : "";
  const awards = view.awards.length
    ? `<ul class="badges">${view.awards.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul>`
    : `<p class="muted">Your first award arrives with your first signed-off step.</p>`;
  const extras = view.extras.length
    ? `<ul class="extras">${view.extras
        .map((e) => `<li class="${e.kind}">${e.kind === "note" ? `“${escapeHtml(e.name)}”` : `${escapeHtml(e.name)} ${e.kind}`}</li>`)
        .join("")}</ul>`
    : `<p class="muted">Some rewards hide a frame, a sticker or a note. None found yet.</p>`;

  return layout({
    title: "My cards",
    viewer,
    active: "cards",
    notice,
    wide: true,
    body: `
      <h1>Hi, ${escapeHtml(view.person.firstName)}</h1>
      ${view.teams.length ? `<p class="muted">You serve with ${escapeHtml(view.teams.join(", "))}.</p>` : ""}
      <div class="home">
        <div class="home-now">
          ${levelPanel(view)}
          ${rankLadder(view.level)}
          ${gift(view)}
          ${next}
        </div>
        <div class="home-cards">
          ${view.sets.length ? `<h2>Team sets</h2><div class="sets">${setPanels(view.sets)}</div>` : ""}
          <h2>My cards</h2>
          ${cards}
        </div>
        <div class="home-more">
          ${checkInPanel(view)}
          <h2>Snowflakes</h2>
          ${snowflakeShelf(view)}
          <h2>Awards</h2>
          ${awards}
          <h2>Collected</h2>
          ${extras}
        </div>
      </div>`,
  });
}

function nextTier(card: CardView): string {
  if (!card.next) return `<p class="muted">You've earned every tier there is here.</p>`;
  const name = TIER_NAMES[card.next.tier - 1]!;
  if (!card.next.assigned) {
    return `<p class="muted">${name} is next. Ask your ${escapeHtml(card.teamName)} lead to assign it.</p>`;
  }
  if (card.next.total && card.next.done === card.next.total) {
    return `<p>Every ${name} step is done. Open your reward${card.next.tier > card.tier + 1 ? " once the tiers below are finished" : ""}.</p>`;
  }
  return `${meter(card.next.done, card.next.total, `Progress to ${name}`)}
    <p class="muted small">${card.next.done} of ${card.next.total} steps to ${name}</p>`;
}

function cardControls(view: PersonView, card: CardView): string {
  const frames = collectedFrames(view);
  const base = `/me/cards/${card.positionId}`;
  const picker = frames.length
    ? `<form method="post" action="${base}/frame" class="panel row">
        <label for="frame">Frame</label>
        <select id="frame" name="frame">
          <option value="none">No frame</option>
          ${frames.map((f) => `<option${f === card.frame ? " selected" : ""}>${escapeHtml(f)}</option>`).join("")}
        </select>
        <button type="submit">Use frame</button>
      </form>`
    : "";
  let share: string;
  if (!card.tier) {
    share = `<p class="muted">You can share this card once you've earned Bronze.</p>`;
  } else if (card.shareToken) {
    const link = `/share/${encodeURIComponent(card.shareToken)}`;
    share = `<div class="panel">
      <p>Anyone with this link can see your card.</p>
      <p><a href="${link}">See the public card</a></p>
      <button type="button" data-copy="${link}" hidden>Copy link</button>
      ${button(`${base}/share`, "Stop sharing", { on: "false" }, "quiet")}
    </div>`;
  } else {
    share = `<p>${button(`${base}/share`, "Share my card", { on: "true" }, "quiet")}</p>`;
  }
  return picker + share;
}

export function positionPage(view: PersonView, card: CardView, viewer: Viewer, notice?: string): string {
  const tiers = view.paths
    .filter((p) => p.positionId === card.positionId)
    .sort((a, b) => a.tier - b.tier)
    .map((p) => `<h2>${TIER_NAMES[p.tier - 1]}</h2>
      ${stepList(p.steps, { reached: (id) => view.checkpoints.has(`${p.id}:${id}`) })}`)
    .join("");
  return layout({
    title: card.positionName,
    viewer,
    active: "cards",
    notice,
    wide: true,
    body: `
      <h1>${escapeHtml(card.positionName)}</h1>
      <div class="split">
        <aside class="rail">
          <div class="hero-card">${cardHtml(card)}</div>
          ${gift(view)}
          ${nextTier(card)}
          ${cardControls(view, card)}
        </aside>
        <div>${tiers}</div>
      </div>`,
  });
}
