// The whole app: one Express server that serves the pages from one container.

import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler } from "express";
import { signedInId, signIn, signOut } from "./auth.ts";
import type { Db } from "./db.ts";
import { DEMO_PEOPLE } from "./demo.ts";
import { fullName, type Directory } from "./directory.ts";
import { RuleError, type RewardsContext } from "./rewards.ts";
import { builderRoutes } from "./routes/builder.ts";
import { notFound } from "./routes/http.ts";
import { leadRoutes } from "./routes/lead.ts";
import { lookupRoutes } from "./routes/lookup.ts";
import { meRoutes } from "./routes/me.ts";
import { shareRoutes } from "./routes/share.ts";
import { escapeHtml, layout } from "./views/layout.ts";
import { signInPage, type DemoChoice } from "./views/sign-in.ts";
import { welcomePage } from "./views/welcome.ts";

const DEMO_ABOUT: Record<string, string> = {
  [DEMO_PEOPLE.productionLead]: "Leads the Production team",
  [DEMO_PEOPLE.volunteer]: "Just starting, one step short of a Bronze card",
  [DEMO_PEOPLE.midway]: "Part way there, with a Gold card",
  [DEMO_PEOPLE.multiTeam]: "Growing on four different teams",
  [DEMO_PEOPLE.veteran]: "Veteran with the whole Diamond Camera Team",
  [DEMO_PEOPLE.lapsed]: "Safety training has expired",
};

export function createApp(db: Db, directory: Directory, options: Partial<RewardsContext> = {}) {
  const ctx: RewardsContext = { ...options, db, directory };
  const app = express();
  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  app.get("/", (req, res) => {
    res.type("html").send(welcomePage(Boolean(signedInId(req))));
  });

  async function demoChoices(): Promise<DemoChoice[]> {
    const found = await Promise.all(Object.values(DEMO_PEOPLE).map((id) => directory.person(id)));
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

  for (const routes of [meRoutes, shareRoutes, leadRoutes, lookupRoutes, builderRoutes]) app.use(routes(ctx));
  app.use((_req, res) => notFound(res));

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = typeof error?.status === "number" ? error.status : 500;
    const rule = error instanceof RuleError;
    if (!rule) console.error("Request failed:", error instanceof Error ? error.message : "unknown error");
    const said = rule ? escapeHtml(error.message) : "Something went wrong.";
    res.status(status).type("html").send(
      layout({ title: "Not done", body: `<h1>${said}</h1><p><a href="/me">Back to my cards</a></p>` }),
    );
  };
  app.use(onError);

  return app;
}
