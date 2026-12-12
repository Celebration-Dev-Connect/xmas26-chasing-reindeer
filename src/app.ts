// The whole app: one Express server that serves the pages from one container.

import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler } from "express";
import { signedInId, signIn, signOut } from "./auth.ts";
import type { Db } from "./db.ts";
import { withDemoPeople } from "./demo-people.ts";
import { DEMO_PEOPLE } from "./demo.ts";
import { fullName, type Directory } from "./directory.ts";
import { RuleError, type RewardsContext } from "./rewards.ts";
import { builderRoutes } from "./routes/builder.ts";
import { notFound } from "./routes/http.ts";
import { leadRoutes } from "./routes/lead.ts";
import { lookupRoutes } from "./routes/lookup.ts";
import { meRoutes } from "./routes/me.ts";
import { shareRoutes } from "./routes/share.ts";
import { withTeamPaths } from "./team-paths.ts";
import { escapeHtml, layout } from "./views/layout.ts";
import { signInPage, type DemoChoice } from "./views/sign-in.ts";
import { welcomePage } from "./views/welcome.ts";

const DEMO_ABOUT: Record<string, string> = {
  [DEMO_PEOPLE.productionLead]: "Leads the Production team",
  [DEMO_PEOPLE.graphicsLead]: "Leads Production Graphics and the new Audio team",
  [DEMO_PEOPLE.lightingLead]: "Leads the new Lighting team",
  [DEMO_PEOPLE.audioLead]: "Leads the new Audio team, with no plans yet",
  [DEMO_PEOPLE.volunteer]: "Just starting, one step short of a Bronze card",
  [DEMO_PEOPLE.midway]: "Part way there, with a Gold card",
  [DEMO_PEOPLE.multiTeam]: "Growing on four different teams",
  [DEMO_PEOPLE.veteran]: "Veteran with the whole Diamond Camera Team",
  [DEMO_PEOPLE.showcase]: "Has it all: every rank of card, on five teams",
  [DEMO_PEOPLE.lapsed]: "Safety training has expired",
};

export function createApp(db: Db, base: Directory, options: Partial<RewardsContext> = {}) {
  const directory = withTeamPaths(withDemoPeople(base, db), db);
  const ctx: RewardsContext = { ...options, db, directory };
  const app = express();
  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  app.get("/", (req, res) => {
    res.type("html").send(welcomePage(Boolean(signedInId(req))));
  });

  // After "/", so the health check never waits for the database.
  app.use(async (_req, _res, next) => {
    await directory.refresh();
    next();
  });

  async function signInScreen(problem?: string): Promise<string> {
    const found = await Promise.all(Object.values(DEMO_PEOPLE).map((id) => directory.person(id)));
    const demo: DemoChoice[] = found.filter((p) => p !== undefined)
      .map((p) => ({ id: p.id, name: fullName(p), about: DEMO_ABOUT[p.id]! }));
    const teams = await directory.teams();
    const positions = (await directory.positions()).filter((p) => !p.shared); // nobody joins a team path
    const joined: DemoChoice[] = [];
    for (const person of directory.joined().reverse()) {
      const [position] = await directory.positionsOf(person.id);
      joined.push({ id: person.id, name: fullName(person), about: position?.name ?? "" });
    }
    const places = teams
      .map((team) => ({ team: team.name, positions: positions.filter((p) => p.teamId === team.id) }))
      .filter((place) => place.positions.length);
    return signInPage({ demo, joined, places }, problem);
  }

  app.get("/sign-in", async (_req, res) => {
    res.type("html").send(await signInScreen());
  });

  app.post("/join", async (req, res) => {
    let person;
    try {
      person = await directory.join({
        firstName: req.body?.firstName, lastName: req.body?.lastName, positionId: req.body?.position,
      });
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      res.status(400).type("html").send(await signInScreen(error.message));
      return;
    }
    signIn(res, person.id);
    res.redirect(303, "/me");
  });

  app.post("/sign-in", async (req, res) => {
    const picked = String(req.body?.person ?? "");
    const person = Object.hasOwn(DEMO_ABOUT, picked) || directory.joined().some((p) => p.id === picked)
      ? await directory.person(picked)
      : await directory.findByEmail(String(req.body?.email ?? ""));
    if (!person) {
      res.status(400).type("html").send(await signInScreen("No one has that email."));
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
