// The whole app: one Express server that serves the pages from one container.

import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler } from "express";
import { currentPerson, requireUser, signedInId, signIn, signOut } from "./auth.ts";
import type { Db } from "./db.ts";
import { DEMO_PEOPLE } from "./demo.ts";
import { fullName, type Directory } from "./directory.ts";
import { escapeHtml, layout } from "./views/layout.ts";
import { signInPage, type DemoChoice } from "./views/sign-in.ts";
import { welcomePage } from "./views/welcome.ts";

const DEMO_ABOUT: Record<string, string> = {
  [DEMO_PEOPLE.volunteer]: "Volunteer, one step short of a Bronze card",
  [DEMO_PEOPLE.filmLead]: "Leads the Film team",
  [DEMO_PEOPLE.productionLead]: "Leads the Production team",
  [DEMO_PEOPLE.lapsed]: "Volunteer whose safety training has expired",
};

export function createApp(db: Db, directory: Directory) {
  const app = express();
  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  app.get("/", (req, res) => {
    res.type("html").send(welcomePage(Boolean(signedInId(req))));
  });

  async function demoChoices(): Promise<DemoChoice[]> {
    const found = await Promise.all(Object.keys(DEMO_ABOUT).map((id) => directory.person(id)));
    return found.filter((p) => p !== undefined).map((p) => ({ id: p.id, name: fullName(p), about: DEMO_ABOUT[p.id]! }));
  }

  app.get("/sign-in", async (_req, res) => {
    try {
      res.type("html").send(signInPage(await demoChoices()));
    } catch {
      res.status(503).type("html").send(signInPage([], "Sign-in isn't working right now. Try again in a moment."));
    }
  });

  app.post("/sign-in", async (req, res) => {
    const picked = String(req.body?.person ?? "");
    const person = Object.hasOwn(DEMO_ABOUT, picked)
      ? await directory.person(picked)
      : await directory.findByEmail(String(req.body?.email ?? ""));
    if (!person) {
      res.status(400).type("html").send(signInPage(await demoChoices(), "No one has that email."));
      return;
    }
    signIn(res, person.id);
    res.redirect(303, "/me");
  });

  app.post("/sign-out", (_req, res) => {
    signOut(res);
    res.redirect(303, "/");
  });

  // Stands in until the card collection is built (tasks T012 and T013).
  app.get("/me", requireUser(directory), (_req, res) => {
    const name = fullName(currentPerson(res));
    res.type("html").send(
      layout({
        title: "My cards",
        signedInAs: name,
        body: `<h1>Hi, ${escapeHtml(currentPerson(res).firstName)}.</h1>
          <p class="panel">You're signed in. Your card collection is being built next.</p>`,
      }),
    );
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = typeof error?.status === "number" ? error.status : 500;
    console.error("Request failed:", error instanceof Error ? error.message : "unknown error");
    res.status(status).type("html").send(layout({ title: "Oops", body: "<h1>Something went wrong.</h1>" }));
  };
  app.use(onError);

  return app;
}
