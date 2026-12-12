import { Router } from "express";
import { currentPerson, requireAnyLeader, requireUser, viewer } from "../auth.ts";
import type { RewardsContext } from "../rewards.ts";
import { positionStatuses } from "../view.ts";
import { personPage, searchPage } from "../views/lookup.ts";
import { notFound } from "./http.ts";

export function lookupRoutes(ctx: RewardsContext): Router {
  const router = Router();
  const signedIn = requireUser(ctx.directory);

  router.get("/lookup", signedIn, requireAnyLeader, async (req, res) => {
    const query = String(req.query.q ?? "").slice(0, 80);
    res.type("html").send(searchPage(query, await ctx.directory.search(query), viewer(res)));
  });

  router.get("/lookup/:personId", signedIn, requireAnyLeader, async (req, res) => {
    const person = await ctx.directory.person(String(req.params.personId));
    if (!person) return notFound(res);
    const me = currentPerson(res).id;
    const led = new Set((await ctx.directory.teams()).filter((t) => t.leaderIds.includes(me)).map((t) => t.id));
    res.type("html").send(personPage(
      person,
      await positionStatuses(ctx, person.id),
      { leadsTeam: (teamId) => led.has(teamId), self: person.id === me },
      viewer(res),
    ));
  });

  return router;
}
