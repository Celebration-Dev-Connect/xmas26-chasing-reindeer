import type { Position } from "../directory.ts";
import { escapeHtml, layout } from "./layout.ts";

export type DemoChoice = { id: string; name: string; about: string };

export type SignIn = {
  demo: DemoChoice[];
  /** People who added themselves, newest first. */
  joined: DemoChoice[];
  places: { team: string; positions: Position[] }[];
};

const choices = (people: DemoChoice[]) =>
  people
    .map(
      (d) => `<form method="post" action="/sign-in">
          <input type="hidden" name="person" value="${escapeHtml(d.id)}" />
          <button class="choice" type="submit">${escapeHtml(d.name)}<span>${escapeHtml(d.about)}</span></button>
        </form>`,
    )
    .join("");

export function signInPage({ demo, joined, places }: SignIn, problem?: string): string {
  const options = places
    .map((place) => `<optgroup label="${escapeHtml(place.team)}">${place.positions
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
      .join("")}</optgroup>`)
    .join("");
  return layout({
    title: "Sign in",
    body: `
      <h1>Who's serving?</h1>
      ${problem ? `<p class="panel alert" role="alert">${escapeHtml(problem)}</p>` : ""}
      <form class="panel join" method="post" action="/join">
        <h2>New here? Jump in</h2>
        <label for="firstName">First name</label>
        <input id="firstName" name="firstName" autocomplete="given-name" maxlength="30" required />
        <label for="lastName">Last name (optional)</label>
        <input id="lastName" name="lastName" autocomplete="off" maxlength="30" />
        <label for="position">Where you'll serve</label>
        <select id="position" name="position" required>
          <option value="">Pick a position</option>${options}
        </select>
        <p class="muted small">This is a public demo: anyone with the link can see the name, so a nickname is fine.</p>
        <button type="submit">Start collecting</button>
      </form>
      ${joined.length ? `<div class="panel"><strong>Joined the demo</strong>${choices(joined)}</div>` : ""}
      ${demo.length ? `<div class="panel"><strong>Or try a demo person</strong>${choices(demo)}</div>` : ""}
      <form class="panel" method="post" action="/sign-in">
        <label for="email">Sign in by email</label>
        <input id="email" name="email" type="email" autocomplete="email" required />
        <button type="submit">Sign in</button>
      </form>`,
  });
}
