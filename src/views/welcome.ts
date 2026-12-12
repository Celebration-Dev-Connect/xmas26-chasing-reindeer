// The front page. It reads nothing from the database or Planning Center, because the Launchpad uses
// it as the health check.

import { cardHtml } from "./card.ts";
import { layout } from "./layout.ts";

// The climb in three cards. A wide screen moves the Diamond to the middle (styles.css).
const EXAMPLES = [
  { tier: 1, positionName: "Graphics 1", when: "Your first few Sundays" },
  { tier: 3, positionName: "Camera 2", when: "Running it on your own" },
  { tier: 5, positionName: "Video Director", when: "The one you brag about" },
];

const PITCHES = [
  {
    icon: "🧭",
    title: "Always know what's next",
    text: "Every position has a clear path, step by step. No more hunting through spreadsheets.",
  },
  {
    icon: "🎁",
    title: "Unwrap your progress",
    text: "Sign-offs turn into XP, new ranks and surprises you open yourself.",
  },
  {
    icon: "✅",
    title: "See who's ready",
    text: "Leaders can check what anyone is trained to do, even five minutes before service.",
  },
];

export function welcomePage(signedIn: boolean): string {
  const cta = `<a class="button big" href="${signedIn ? "/me" : "/sign-in"}">${signedIn ? "Go to my cards" : "Sign in and start collecting"}</a>`;
  const cards = EXAMPLES.map(({ when, ...card }) => `<figure>
      ${cardHtml({ ...card, teamName: "Production" })}
      <figcaption>${when}</figcaption>
    </figure>`).join("");
  const pitches = PITCHES.map((p) => `<li>
      <span class="pitch-icon" aria-hidden="true">${p.icon}</span>
      <h3>${p.title}</h3>
      <p>${p.text}</p>
    </li>`).join("");
  return layout({
    title: "Welcome",
    wide: true,
    body: `
      <div class="landing">
        <h1>Serve Sunday.<br />Earn the card.</h1>
        <p class="lead">Volunteer training that feels like collecting cards. Learn a position, get signed off and climb from Bronze to Diamond.</p>
        <p>${cta}</p>
        <h2>Cards you could earn</h2>
        <div class="showcase">${cards}</div>
        <p class="muted small">Go on, tilt one. Master every camera and you're the Diamond Camera Team.</p>
        <ul class="pitches">${pitches}</ul>
        <p>${cta}</p>
        <p class="muted small">A hackathon prototype. Everyone here is invented.</p>
      </div>`,
  });
}
