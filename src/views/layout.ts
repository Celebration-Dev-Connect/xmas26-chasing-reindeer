// The HTML shell every page uses. Anything from outside the code goes through escapeHtml.

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function layout({ title, body, signedInAs }: { title: string; body: string; signedInAs?: string }): string {
  const account = signedInAs
    ? `<form method="post" action="/sign-out" class="account">
         <span>${escapeHtml(signedInAs)}</span>
         <button class="quiet" type="submit">Sign out</button>
       </form>`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} · Serve Ready</title>
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <header class="top">
      <a class="brand" href="/">Serve <em>Ready</em></a>
      ${account}
    </header>
    <main>
${body}
    </main>
  </body>
</html>`;
}
