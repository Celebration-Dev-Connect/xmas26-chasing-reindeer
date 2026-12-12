// The front page. It reads nothing from the database or Planning Center, because the Launchpad uses
// it as the health check.

import { cardHtml } from "./card.ts";
import { layout } from "./layout.ts";

export function welcomePage(signedIn: boolean): string {
  return layout({
    title: "Welcome",
    body: `
      <h1>Volunteer training that feels like collecting cards.</h1>
      <p>Learn a position step by step, open your rewards, and work your way from Bronze to Diamond.</p>
      <p><a class="button big" href="${signedIn ? "/me" : "/sign-in"}">${signedIn ? "Go to my cards" : "Sign in"}</a></p>
      <div class="hero-card">${cardHtml({ tier: 5, positionName: "Camera 3", teamName: "Production" })}</div>
      <p class="muted small centred">Drag the card to catch the light.</p>
      <p class="muted">A hackathon prototype. Everyone here is invented.</p>`,
  });
}
