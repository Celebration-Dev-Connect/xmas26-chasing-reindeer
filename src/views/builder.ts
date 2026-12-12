// Where leads build a path, share steps between teams and copy each other's work.

import type { Position, Team } from "../directory.ts";
import type { Path, Step } from "../paths.ts";
import { CATEGORY_XP, TIER_NAMES } from "../rewards.ts";
import { escapeHtml, layout, type Viewer } from "./layout.ts";
import { button, categoryName } from "./parts.ts";

export type Builder = {
  position: Position;
  team: Team;
  tier: number;
  path?: Path;
  steps: (Step & { checkpoint: boolean })[];
  reusable: Step[];
  teamName: (teamId: string) => string;
  /** Published paths that could be copied into an empty tier. */
  sources: { id: number; label: string }[];
  copying?: { id: number; label: string; steps: Step[] };
};

/** The same fields make the "add a step" row and a step's edit form. */
function stepFields(step?: Step): string {
  const id = step?.id ?? "new";
  const options = Object.entries(CATEGORY_XP)
    .map(([key, xp]) => `<option value="${key}"${step?.category === key ? " selected" : ""}>${categoryName(key)}, ${xp} XP</option>`)
    .join("");
  return `<div class="f-title"><label for="title-${id}">Title</label>
      <input id="title-${id}" name="title" maxlength="120" required value="${escapeHtml(step?.title ?? "")}" /></div>
    <div class="f-category"><label for="category-${id}">Category (sets the XP)</label>
      <select id="category-${id}" name="category">${options}</select></div>
    <div class="f-months"><label for="months-${id}">Expires after (months)</label>
      <input id="months-${id}" name="validMonths" type="number" min="1" max="60" placeholder="Never" value="${step?.validMonths ?? ""}" /></div>
    <div class="f-instructions"><label for="instructions-${id}">Instructions (optional)</label>
      <textarea id="instructions-${id}" name="instructions" maxlength="2000">${escapeHtml(step?.instructions ?? "")}</textarea></div>`;
}

function emptyTier(b: Builder): string {
  const base = `/lead/positions/${b.position.id}`;
  if (b.copying) {
    const rows = b.copying.steps
      .map((s) => `<fieldset class="panel"><legend>${escapeHtml(s.title)}</legend>
        <label class="choice-row"><input type="radio" name="step_${s.id}" value="use" checked /> Use shared (stays linked)</label>
        <label class="choice-row"><input type="radio" name="step_${s.id}" value="copy" /> Make a copy (yours to change)</label>
      </fieldset>`)
      .join("");
    return `<h2>Copy ${escapeHtml(b.copying.label)}</h2>
      <form method="post" action="${base}/copy-path" class="copy-grid">
        <input type="hidden" name="tier" value="${b.tier}" />
        <input type="hidden" name="source" value="${b.copying.id}" />
        ${rows}
        <button type="submit">Copy into a draft</button>
      </form>`;
  }
  const sources = b.sources
    .map((s) => `<li><a href="${base}/paths/${b.tier}?copy=${s.id}">${escapeHtml(s.label)}</a></li>`)
    .join("");
  return `<p class="panel">No ${TIER_NAMES[b.tier - 1]} path yet.</p>
    ${button(`${base}/paths/${b.tier}`, "Start an empty path")}
    ${sources ? `<h2>Or copy a team's path</h2><ul class="results">${sources}</ul>` : ""}`;
}

function existingPath(b: Builder, path: Path): string {
  const items = b.steps.map((step) => {
    const action = `/lead/paths/${path.id}/steps/${step.id}`;
    const owned = step.ownerTeamId === b.team.id;
    return `<li class="step">
      <div class="c-title">
        <p class="step-title">${escapeHtml(step.title)}${step.checkpoint ? ` <span class="flag">Checkpoint</span>` : ""}</p>
        ${step.instructions ? `<p class="small muted">${escapeHtml(step.instructions)}</p>` : ""}
        ${owned ? "" : `<p class="small muted">Shared from ${escapeHtml(b.teamName(step.ownerTeamId))}</p>`}
      </div>
      <p class="c-meta small">${categoryName(step.category)}, ${CATEGORY_XP[step.category]} XP</p>
      <p class="c-expires small muted">${step.validMonths ? `Expires after ${step.validMonths} months` : "Never expires"}</p>
      <div class="c-order">${button(action, "Up", { action: "up" }, "quiet")}${button(action, "Down", { action: "down" }, "quiet")}</div>
      <div class="c-actions">
        ${button(action, step.checkpoint ? "Remove checkpoint" : "Make checkpoint", { action: "checkpoint" }, "quiet")}
        ${button(action, "Remove", { action: "remove" }, "quiet")}
      </div>
      ${owned
        ? `<details class="edit"><summary>Edit</summary><form method="post" action="${action}" class="step-form">
            <input type="hidden" name="action" value="edit" />${stepFields(step)}
            <button type="submit">Save step</button></form></details>`
        : ""}
    </li>`;
  });
  const head = `<li class="step-head" aria-hidden="true"><span>Step</span><span>Category</span><span>Expiry</span><span>Order</span><span>Actions</span></li>`;
  const inPath = new Set(b.steps.map((s) => s.id));
  const options = b.reusable
    .filter((s) => !inPath.has(s.id))
    .map((s) => `<option value="${s.id}">${escapeHtml(s.title)} (${escapeHtml(b.teamName(s.ownerTeamId))})</option>`)
    .join("");

  return `
    <div class="panel row">
      <p>${path.publishedAt ? "Published. Volunteers can see it." : "Draft. Only your leads can see it."}
        <span class="muted">${b.steps.length} ${b.steps.length === 1 ? "step" : "steps"}</span></p>
      ${path.publishedAt ? "" : button(`/lead/paths/${path.id}/publish`, "Publish")}
    </div>
    ${items.length ? `<ol class="steps plan-table">${head}${items.join("")}</ol>` : `<p class="muted">No steps yet.</p>`}
    <section class="panel">
      <h2>Add a new step</h2>
      <form method="post" action="/lead/paths/${path.id}/steps" class="step-form">
        <input type="hidden" name="mode" value="new" />${stepFields()}
        <button type="submit">Add step</button>
      </form>
    </section>
    ${options
      ? `<section class="panel">
          <h2>Reuse a step</h2>
          <form method="post" action="/lead/paths/${path.id}/steps" class="reuse-form">
            <div><label for="source">Step</label><select id="source" name="stepId">${options}</select></div>
            <button type="submit" name="mode" value="use">Use shared</button>
            <button type="submit" name="mode" value="copy">Make a copy</button>
          </form>
        </section>`
      : ""}`;
}

export function builderPage(b: Builder, viewer: Viewer, notice?: string): string {
  const tiers = TIER_NAMES.map((name, i) =>
    `<a class="chip${i + 1 === b.tier ? " current" : ""}" href="/lead/positions/${b.position.id}/paths/${i + 1}">${name}</a>`,
  ).join("");
  return layout({
    title: `${b.position.name} paths`,
    viewer,
    active: "team",
    notice,
    wide: true,
    body: `
      <p><a href="/lead">Back to my team</a></p>
      <h1>${escapeHtml(b.position.name)}</h1>
      ${b.position.shared ? `<p class="muted">A team path. ${escapeHtml(b.position.shared.who)} get this card.</p>` : ""}
      <nav class="chips">${tiers}</nav>
      ${b.path ? existingPath(b, b.path) : emptyTier(b)}`,
  });
}
