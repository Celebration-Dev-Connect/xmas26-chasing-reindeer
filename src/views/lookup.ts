// "What can they do?" Any leader can read this; only the path's own leads get buttons.

import { TIER_NAMES } from "../rewards.ts";
import { fullName, type Person } from "../directory.ts";
import type { PositionStatus, StepView } from "../view.ts";
import { cardTitle } from "./card.ts";
import { escapeHtml, layout, type Viewer } from "./layout.ts";
import { button, stepList } from "./parts.ts";
import type { PositionSet } from "../sets.ts";
import { setPanels } from "./sets.ts";

export function searchPage(query: string, results: Person[], viewer: Viewer): string {
  const found = results
    .map((p) => `<li><a href="/lookup/${p.id}">${escapeHtml(fullName(p))}</a></li>`)
    .join("");
  return layout({
    title: "Look up",
    viewer,
    active: "lookup",
    body: `
      <h1>What can they do?</h1>
      <form method="get" action="/lookup" class="panel">
        <label for="q">Name</label>
        <input id="q" name="q" type="search" value="${escapeHtml(query)}" required autofocus />
        <button type="submit">Search</button>
      </form>
      ${query ? (found ? `<ul class="results">${found}</ul>` : `<p class="muted">Nobody matches that name.</p>`) : ""}`,
  });
}

export function personPage(
  person: Person,
  statuses: PositionStatus[],
  sets: PositionSet[],
  { leadsTeam, self }: { leadsTeam: (teamId: string) => boolean; self: boolean },
  viewer: Viewer,
): string {
  const sections = statuses.map((s) => {
    const paths = s.paths.map((path) => {
      const actions = (step: StepView) =>
        !self && leadsTeam(path.teamId) && (step.status === "expired" || step.status === "expiring")
          ? button(`/lead/people/${person.id}/paths/${path.id}/steps/${step.id}/sign`, "Sign again", {}, "big")
          : "";
      const needs = path.steps.some((step) => step.status === "expired" || step.status === "expiring");
      return `<details${needs ? " open" : ""}><summary>${TIER_NAMES[path.tier - 1]} steps</summary>${stepList(path.steps, { actions })}</details>`;
    });
    const link = leadsTeam(s.teamId)
      ? `<p><a href="/lead/people/${person.id}/positions/${s.positionId}">Open sign-off</a></p>`
      : "";
    return `<section class="panel">
      <div class="row"><h2>${escapeHtml(cardTitle(s.tier, s.positionName))}</h2>
        <span class="pill ${s.status.toLowerCase().replaceAll(" ", "-")}">${s.status}</span></div>
      <p class="muted">${escapeHtml(s.teamName)} team</p>
      ${link}${paths.join("")}
    </section>`;
  });
  return layout({
    title: fullName(person),
    viewer,
    active: "lookup",
    wide: true,
    body: `
      <p><a href="/lookup">Search again</a></p>
      <h1>${escapeHtml(fullName(person))}</h1>
      <div class="sets">${setPanels(sets)}</div>
      ${sections.join("") || `<p class="panel">No training on record yet.</p>`}`,
  });
}
