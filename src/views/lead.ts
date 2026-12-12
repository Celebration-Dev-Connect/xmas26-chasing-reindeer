// The team lead's screens, built for a phone on a Sunday morning.

import { TIER_NAMES } from "../rewards.ts";
import type { Person, Position, Team } from "../directory.ts";
import { fullName } from "../directory.ts";
import type { PathView, PositionStatus, StepView } from "../view.ts";
import { cardHtml } from "./card.ts";
import { escapeHtml, layout, type Viewer } from "./layout.ts";
import { button, stepList } from "./parts.ts";

export type TeamSummary = {
  team: Team;
  members: { person: Person; positions: Position[] }[];
  positions: { position: Position; tiers: ("published" | "draft" | undefined)[] }[];
};

export function teamPage(teams: TeamSummary[], viewer: Viewer): string {
  const sections = teams.map(({ team, members, positions }) => {
    const people = members
      .map(({ person, positions: held }) => `<li>
        <span>${escapeHtml(fullName(person))}</span>
        <span class="chips">${
          held.map((p) => `<a class="chip" href="/lead/people/${person.id}/positions/${p.id}">${escapeHtml(p.name)}</a>`).join("") ||
          `<span class="muted small">No position here</span>`
        }</span>
      </li>`)
      .join("");
    const builders = positions
      .map(({ position, tiers }) => `<li>
        <span>${escapeHtml(position.name)}</span>
        <span class="chips">${TIER_NAMES.map((name, i) =>
          `<a class="chip ${tiers[i] ?? "empty"}" href="/lead/positions/${position.id}/paths/${i + 1}">${name}${tiers[i] === "draft" ? " draft" : ""}</a>`,
        ).join("")}</span>
      </li>`)
      .join("");
    return `<h2>${escapeHtml(team.name)}</h2>
      <p class="muted">Tap a position to sign someone off.</p>
      <ul class="roster">${people}</ul>
      <details class="panel"><summary>Training paths</summary>
        <p class="muted small">Filled tiers are published. Tap one to build or edit it.</p>
        <ul class="roster">${builders}</ul>
      </details>`;
  });
  return layout({ title: "My team", viewer, active: "team", body: `<h1>My team</h1>${sections.join("")}` });
}

export type SignOffScreen = {
  person: Person;
  position: Position;
  status?: PositionStatus;
  teamName: string;
  /** The person's paths here, in their own order. */
  paths: PathView[];
  assignable: { id: number; tier: number }[];
  self: boolean;
  canUndo: (step: StepView) => boolean;
};

export function signOffPage(screen: SignOffScreen, viewer: Viewer, notice?: string): string {
  const { person, position, status, self } = screen;
  const sections = screen.paths.map((path) => {
    const base = `/lead/people/${person.id}/paths/${path.id}`;
    const actions = (step: StepView) => {
      const sign = self || step.status === "done"
        ? ""
        : button(`${base}/steps/${step.id}/sign`, step.status === "open" ? "Sign off" : "Sign again", {}, "big");
      const undo = !self && step.signed && screen.canUndo(step)
        ? button(`${base}/steps/${step.id}/undo`, "Undo", {}, "quiet")
        : "";
      const order = `<details class="order"><summary>Reorder for ${escapeHtml(person.firstName)}</summary>
        ${(["up", "down", "last"] as const)
          .map((move) => button(`${base}/order`, move === "last" ? "Do last" : `Move ${move}`, { stepId: String(step.id), move }, "quiet"))
          .join("")}
      </details>`;
      return `<div class="actions">${sign}${undo}</div>${order}`;
    };
    return `<h2>${TIER_NAMES[path.tier - 1]}</h2>${stepList(path.steps, { actions })}`;
  });
  const assign = screen.assignable
    .map((p) => button(`/lead/people/${person.id}/paths/${p.id}/assign`, `Assign ${TIER_NAMES[p.tier - 1]}`, {}, "quiet"))
    .join("");

  // The step a lead most likely came for, so they don't have to scroll past the finished ones.
  const up = screen.paths
    .flatMap((path) => path.steps.map((step) => ({ path, step })))
    .find(({ step }) => step.status === "open" || step.status === "expired");
  const quick = up && !self
    ? `<section class="panel up-next">
        <p class="muted">${up.step.status === "open" ? "Next up" : "Needs signing again"}, ${TIER_NAMES[up.path.tier - 1]}</p>
        <p><strong>${escapeHtml(up.step.title)}</strong></p>
        ${button(`/lead/people/${person.id}/paths/${up.path.id}/steps/${up.step.id}/sign`,
          up.step.status === "open" ? "Sign off" : "Sign again", {}, "big")}
      </section>`
    : "";

  return layout({
    title: `${person.firstName}, ${position.name}`,
    viewer,
    active: "team",
    notice,
    body: `
      <h1>${escapeHtml(fullName(person))}</h1>
      <div class="hero-card small-card">${cardHtml({
        tier: status?.tier ?? 0, positionName: position.name, teamName: screen.teamName,
        faded: status?.status === "Needs refresher",
      })}</div>
      ${self ? `<p class="panel alert">You can't sign off your own steps.</p>` : ""}
      ${quick}
      ${sections.join("") || `<p class="panel">There's no published path here yet. Build one from My team.</p>`}
      ${assign ? `<section class="panel"><h2>Ready for more?</h2>${assign}</section>` : ""}`,
  });
}
