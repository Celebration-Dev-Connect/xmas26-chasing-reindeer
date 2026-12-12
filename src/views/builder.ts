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

function stepFields(step?: Step): string {
  const id = step?.id ?? "new";
  const options = Object.entries(CATEGORY_XP)
    .map(([key, xp]) => `<option value="${key}"${step?.category === key ? " selected" : ""}>${categoryName(key)}, ${xp} XP</option>`)
    .join("");
  return `<label for="title-${id}">Title</label>
    <input id="title-${id}" name="title" maxlength="120" required value="${escapeHtml(step?.title ?? "")}" />
    <label for="category-${id}">Category (sets the XP)</label>
    <select id="category-${id}" name="category">${options}</select>
    <label for="instructions-${id}">Instructions (optional)</label>
    <textarea id="instructions-${id}" name="instructions" maxlength="2000">${escapeHtml(step?.instructions ?? "")}</textarea>
    <label for="months-${id}">Expires after how many months? (optional)</label>
    <input id="months-${id}" name="validMonths" type="number" min="1" max="60" value="${step?.validMonths ?? ""}" />`;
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
      <form method="post" action="${base}/copy-path">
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
      <div>
        <p class="step-title">${escapeHtml(step.title)}${step.checkpoint ? ` <span class="flag">Checkpoint</span>` : ""}</p>
        <p class="muted small">${categoryName(step.category)}, ${CATEGORY_XP[step.category]} XP${
          step.validMonths ? `, expires after ${step.validMonths} months` : ""
        }${owned ? "" : `. Shared from ${escapeHtml(b.teamName(step.ownerTeamId))}`}</p>
        <div class="actions">
          ${button(action, "Up", { action: "up" }, "quiet")}
          ${button(action, "Down", { action: "down" }, "quiet")}
          ${button(action, step.checkpoint ? "Remove checkpoint" : "Make checkpoint", { action: "checkpoint" }, "quiet")}
          ${button(action, "Remove", { action: "remove" }, "quiet")}
        </div>
        ${owned
          ? `<details><summary>Edit</summary><form method="post" action="${action}">
              <input type="hidden" name="action" value="edit" />${stepFields(step)}
              <button type="submit">Save step</button></form></details>`
          : ""}
      </div>
    </li>`;
  });
  const inPath = new Set(b.steps.map((s) => s.id));
  const options = b.reusable
    .filter((s) => !inPath.has(s.id))
    .map((s) => `<option value="${s.id}">${escapeHtml(s.title)} (${escapeHtml(b.teamName(s.ownerTeamId))})</option>`)
    .join("");

  return `
    <div class="panel row">
      <p>${path.publishedAt ? "Published. Volunteers can see it." : "Draft. Only your leads can see it."}</p>
      ${path.publishedAt ? "" : button(`/lead/paths/${path.id}/publish`, "Publish")}
    </div>
    ${items.length ? `<ol class="steps plain">${items.join("")}</ol>` : `<p class="muted">No steps yet.</p>`}
    <details class="panel"${items.length ? "" : " open"}><summary>Add a new step</summary>
      <form method="post" action="/lead/paths/${path.id}/steps">
        <input type="hidden" name="mode" value="new" />${stepFields()}
        <button type="submit">Add step</button>
      </form>
    </details>
    ${options
      ? `<details class="panel"><summary>Reuse a step</summary>
          <form method="post" action="/lead/paths/${path.id}/steps">
            <label for="source">Step</label>
            <select id="source" name="stepId">${options}</select>
            <div class="actions">
              <button type="submit" name="mode" value="use">Use shared</button>
              <button type="submit" name="mode" value="copy">Make a copy</button>
            </div>
          </form>
        </details>`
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
    body: `
      <p><a href="/lead">Back to my team</a></p>
      <h1>${escapeHtml(b.position.name)}</h1>
      <nav class="chips">${tiers}</nav>
      ${b.path ? existingPath(b, b.path) : emptyTier(b)}`,
  });
}
