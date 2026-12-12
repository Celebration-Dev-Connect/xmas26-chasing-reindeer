// The front page. It reads nothing from the database or Planning Center, because the Launchpad uses
// it as the health check.

import { layout } from "./layout.ts";

export function welcomePage(signedIn: boolean): string {
  return layout({
    title: "Welcome",
    body: `
      <h1>Volunteer training that feels like collecting cards.</h1>
      <p>Learn a position step by step, open your rewards, and work your way from Bronze to Diamond.</p>
      <p><a class="button" href="${signedIn ? "/me" : "/sign-in"}">${signedIn ? "Go to my cards" : "Sign in"}</a></p>
      <p class="muted">A hackathon prototype. Everyone here is invented.</p>`,
  });
}
