import { Router } from "express";
import { currentPerson, requireAnyLeader, requireUser, viewer } from "../auth.ts";
import type { RewardsContext } from "../rewards.ts";
import { positionSets } from "../sets.ts";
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
    const teams = await ctx.directory.teams();
    const led = new Set(teams.filter((t) => t.leaderIds.includes(me)).map((t) => t.id));
    const statuses = await positionStatuses(ctx, person.id);
    const sets = positionSets(await ctx.directory.positions(), (id) => teams.find((t) => t.id === id)?.name ?? "",
      new Map(statuses.map((s) => [s.positionId, { tier: s.tier, lapsed: s.status === "Needs refresher" }])));
    res.type("html").send(personPage(
      person,
      statuses,
      sets,
      { leadsTeam: (teamId) => led.has(teamId), self: person.id === me },
      viewer(res),
    ));
  });

  return router;
}
