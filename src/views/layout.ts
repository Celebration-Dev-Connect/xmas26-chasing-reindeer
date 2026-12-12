// The HTML shell every page uses. Anything from outside the code goes through escapeHtml.

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Who is looking, for the header. */
export type Viewer = { name: string; leader: boolean };

type Page = { title: string; body: string; viewer?: Viewer; active?: "cards" | "team" | "lookup"; notice?: string; wide?: boolean };

export function layout({ title, body, viewer, active, notice, wide }: Page): string {
  const tab = (href: string, key: Page["active"], label: string) =>
    `<a href="${href}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`;
  const account = viewer
    ? `<form method="post" action="/sign-out" class="account">
         <span>${escapeHtml(viewer.name)}</span>
         <button class="quiet" type="submit">Sign out</button>
       </form>`
    : "";
  const tabs = viewer
    ? `<nav class="tabs">${tab("/me", "cards", "My cards")}${
        viewer.leader ? tab("/lead", "team", "My team") + tab("/lookup", "lookup", "Look up") : ""
      }</nav>`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#070b18" />
    <title>${escapeHtml(title)} · Serve Ready</title>
    <link rel="icon" href="/favicon.svg" />
    <link rel="stylesheet" href="/styles.css" />
    <script src="/reveal.js" defer></script>
    <script src="/card.js" type="module"></script>
    <script src="/deck.js" type="module"></script>
    <script src="/snow.js" type="module"></script>
  </head>
  <body>
    <header class="top">
      <a class="brand" href="/">Serve Ready</a>
      ${account}
    </header>
    ${tabs}
    <main${wide ? ' class="wide"' : ""}>
${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ""}
${body}
    </main>
  </body>
</html>`;
}
