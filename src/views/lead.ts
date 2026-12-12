// The team lead's screens, built for a phone on a Sunday morning.

import { TIER_NAMES } from "../rewards.ts";
import type { Person, Position, Team } from "../directory.ts";
import { fullName } from "../directory.ts";
import type { PathView, PositionStatus, StepView } from "../view.ts";
import { positionSets } from "../sets.ts";
import type { Scope } from "../team-paths.ts";
import { cardHtml } from "./card.ts";
import { setChips } from "./sets.ts";
import { escapeHtml, layout, type Viewer } from "./layout.ts";
import { button, stepList } from "./parts.ts";

/** One person in one position, as the tracker shows it. */
export type Cell = {
  tier: number;
  status?: PositionStatus["status"];
  /** The tier being worked on. */
  next?: { tier: number; done: number; total: number };
};

export type TeamSummary = {
  team: Team;
  /** What this lead calls it: the team, or their part of it. */
  title: string;
  /** Who they could add a team path for. */
  scopes: Scope[];
  members: { person: Person; positions: Position[]; cells: Map<string, Cell> }[];
  positions: { position: Position; tiers: ("published" | "draft" | undefined)[] }[];
};

function trackerCell(person: Person, position: Position, cell: Cell): string {
  const rank = cell.tier ? TIER_NAMES[cell.tier - 1]! : "In training";
  const progress = cell.status === "Needs refresher"
    ? "Needs refresher"
    : cell.next
      ? `${cell.next.done}/${cell.next.total} to ${TIER_NAMES[cell.next.tier - 1]}`
      : cell.tier ? "Ready" : "No path yet";
  return `<a class="cell t${cell.tier}${cell.status === "Needs refresher" ? " lapsed" : ""}" href="/lead/people/${person.id}/positions/${position.id}">
    <span class="cell-position">${escapeHtml(position.name)}</span>
    <strong>${rank}</strong>
    <span class="cell-sub">${progress}</span>
  </a>`;
}

/** Under a team path's name: who it's for. */
const forWhom = (position: Position) =>
  position.shared ? `<span class="for-whom">${escapeHtml(position.shared.who)}</span>` : "";

function addTeamPath({ team, scopes }: TeamSummary): string {
  if (!scopes.length) return "";
  const id = escapeHtml(team.id);
  return `<form class="panel team-path" method="post" action="/lead/teams/${id}/paths">
    <h3>Add a team path</h3>
    <p class="muted small">Training that several positions share. It has its own card.</p>
    <label for="name-${id}">Name</label>
    <input id="name-${id}" name="name" maxlength="40" required />
    <label for="for-${id}">Who's it for?</label>
    <select id="for-${id}" name="family">
      ${scopes.map((s) => `<option value="${escapeHtml(s.family ?? "")}">${escapeHtml(s.who)}</option>`).join("")}
    </select>
    <button type="submit">Add team path</button>
  </form>`;
}

function addSomeone({ team, positions }: TeamSummary): string {
  const real = positions.map((p) => p.position).filter((p) => !p.shared);
  if (!real.length) return "";
  const id = escapeHtml(team.id);
  return `<form class="panel team-path" method="post" action="/lead/people">
    <h3>Add someone</h3>
    <p class="muted small">A name already here gives them another position. A new name makes a demo person.</p>
    <label for="who-${id}">Name</label>
    <input id="who-${id}" name="name" list="people" maxlength="61" required autocomplete="off" />
    <label for="where-${id}">Position</label>
    <select id="where-${id}" name="position">
      ${real.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("")}
    </select>
    <button type="submit">Add to team</button>
  </form>`;
}

function tracker({ team, members, positions }: TeamSummary): string {
  if (!members.length) return `<p class="panel">No one serves here yet. People appear here when they join.</p>`;
  const rows = members.map(({ person, positions: held, cells }) => {
    const holds = new Set(held.map((p) => p.id));
    const tds = held.length
      ? positions.map(({ position }) => holds.has(position.id)
          ? `<td>${trackerCell(person, position, cells.get(position.id) ?? { tier: 0 })}</td>`
          : `<td class="none"></td>`).join("")
      : `<td class="nothing" colspan="${positions.length || 1}"><span class="muted small">No position here</span></td>`;
    const sets = positionSets(positions.map((p) => p.position), () => team.name,
      new Map([...cells].map(([id, c]) => [id, { tier: c.tier, lapsed: c.status === "Needs refresher" }])));
    return `<tr><th scope="row">${escapeHtml(fullName(person))}${setChips(sets)}</th>${tds}</tr>`;
  });
  return `<div class="sheet"><table class="matrix tracker">
    <thead><tr><th scope="col">Person</th>${positions.map((p) => `<th scope="col">${escapeHtml(p.position.name)}${forWhom(p.position)}</th>`).join("")}</tr></thead>
    <tbody>${rows.join("")}</tbody>
  </table></div>`;
}

function plans({ positions }: TeamSummary): string {
  const rows = positions.map(({ position, tiers }) => {
    const cells = TIER_NAMES.map((name, i) => {
      const state = tiers[i];
      return `<td><a class="plan ${state ?? "empty"}" href="/lead/positions/${position.id}/paths/${i + 1}">
        <span class="cell-position">${name}</span>
        <span>${state === "published" ? "Published" : state === "draft" ? "Draft" : "+ Add"}</span></a></td>`;
    }).join("");
    return `<tr><th scope="row">${escapeHtml(position.name)}${forWhom(position)}</th>${cells}</tr>`;
  });
  return `<div class="sheet"><table class="matrix plans">
    <thead><tr><th scope="col">Position</th>${TIER_NAMES.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
    <tbody>${rows.join("")}</tbody>
  </table></div>`;
}

export function teamPage(teams: TeamSummary[], names: string[], viewer: Viewer, notice?: string): string {
  const sections = teams.map((summary) => `<h2>${escapeHtml(summary.title)}</h2>
      <p class="muted">Tap a rank to sign someone off.</p>
      ${tracker(summary)}
      ${addSomeone(summary)}
      <h2>Training paths</h2>
      <p class="muted">Tap a tier to build or edit its path.</p>
      ${plans(summary)}
      ${addTeamPath(summary)}`);
  const people = `<datalist id="people">${names.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("")}</datalist>`;
  return layout({
    title: "My team", viewer, active: "team", notice, wide: true,
    body: `<h1>My team</h1>${sections.join("")}${people}`,
  });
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
    wide: true,
    body: `
      <h1>${escapeHtml(fullName(person))}</h1>
      <div class="split">
        <aside class="rail">
          <div class="hero-card small-card">${cardHtml({
            tier: status?.tier ?? 0, positionName: position.name, teamName: screen.teamName,
            faded: status?.status === "Needs refresher",
          })}</div>
          ${self ? `<p class="panel alert">You can't sign off your own steps.</p>` : ""}
          ${quick}
          ${assign ? `<section class="panel"><h2>Ready for more?</h2><div class="actions">${assign}</div></section>` : ""}
        </aside>
        <div>
          ${sections.join("") || `<p class="panel">There's no published path here yet. Build one from My team.</p>`}
        </div>
      </div>`,
  });
}
