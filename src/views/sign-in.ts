import { escapeHtml, layout } from "./layout.ts";

export type DemoChoice = { id: string; name: string; about: string };

export function signInPage(demo: DemoChoice[], problem?: string): string {
  const choices = demo
    .map(
      (d) => `<form method="post" action="/sign-in">
          <input type="hidden" name="person" value="${escapeHtml(d.id)}" />
          <button class="choice" type="submit">${escapeHtml(d.name)}<span>${escapeHtml(d.about)}</span></button>
        </form>`,
    )
    .join("");
  return layout({
    title: "Sign in",
    body: `
      <h1>Who's serving?</h1>
      ${problem ? `<p class="panel alert" role="alert">${escapeHtml(problem)}</p>` : ""}
      <form class="panel" method="post" action="/sign-in">
        <label for="email">Your email</label>
        <input id="email" name="email" type="email" autocomplete="email" required />
        <button type="submit">Sign in</button>
      </form>
      ${demo.length ? `<div class="panel"><strong>Or try a demo person</strong>${choices}</div>` : ""}`,
  });
}
