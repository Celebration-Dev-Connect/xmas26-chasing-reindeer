import { Router, type Request, type Response } from "express";
import { currentPerson, requireUser, viewer } from "../auth.ts";
import { ledPositionIds } from "../directory.ts";
import {
  addNewStep, copyPath, createPath, editStep, getPath, livePath, moveInPath, pathStepList, publishedPaths, publishPath,
  readStepInput, removeStep, reusableSteps, reuseStep, toggleCheckpoint,
} from "../paths.ts";
import { TIER_NAMES, type RewardsContext } from "../rewards.ts";
import { builderPage, type Builder } from "../views/builder.ts";
import { createTeamPath } from "../team-paths.ts";
import { intParam, noteFrom, notFound } from "./http.ts";

export function builderRoutes(ctx: RewardsContext): Router {
  const { db, directory } = ctx;
  const router = Router();
  const signedIn = requireUser(directory);

  /** The position, its team and the tier, once the signed-in person is known to lead it. */
  async function tierILead(req: Request, res: Response, tierValue: unknown) {
    const position = (await directory.positions()).find((p) => p.id === req.params.positionId);
    const tier = intParam(tierValue);
    if (!position || !tier || tier > 5) return void notFound(res);
    const team = (await directory.teams()).find((t) => t.id === position.teamId)!;
    if (!(await ledPositionIds(directory, currentPerson(res).id)).has(position.id)) return void res.sendStatus(403);
    return { position, team, tier };
  }

  async function pathILead(req: Request, res: Response) {
    const id = intParam(req.params.pathId);
    const path = id ? await getPath(db, id) : undefined;
    if (!path) return void notFound(res);
    if (!(await ledPositionIds(directory, currentPerson(res).id)).has(path.positionId)) return void res.sendStatus(403);
    return path;
  }

  const builderUrl = (positionId: string, tier: number, note?: string) =>
    `/lead/positions/${positionId}/paths/${tier}${note ? `?note=${note}` : ""}`;

  router.post("/lead/teams/:teamId/paths", signedIn, async (req, res) => {
    const id = await createTeamPath(ctx, {
      personId: currentPerson(res).id, teamId: String(req.params.teamId), name: req.body?.name, family: req.body?.family,
    });
    res.redirect(303, builderUrl(id, 1));
  });

  router.get("/lead/positions/:positionId/paths/:tier", signedIn, async (req, res) => {
    const found = await tierILead(req, res, req.params.tier);
    if (!found) return;
    const { position, team, tier } = found;
    const teams = await directory.teams();
    const positions = await directory.positions();
    const path = await livePath(db, position.id, tier);
    const label = (p: { positionId: string; tier: number; teamId: string }) =>
      `${TIER_NAMES[p.tier - 1]} ${positions.find((x) => x.id === p.positionId)?.name}, ${teams.find((t) => t.id === p.teamId)?.name} team`;

    const sources = path ? [] : (await publishedPaths(db)).map((p) => ({ id: p.id, label: label(p) }));
    const chosen = sources.find((s) => s.id === intParam(req.query.copy));
    const view: Builder = {
      position,
      team,
      tier,
      path,
      steps: path ? await pathStepList(db, path.id) : [],
      reusable: path ? await reusableSteps(db, team.id) : [],
      teamName: (id) => teams.find((t) => t.id === id)?.name ?? "another",
      sources,
      copying: chosen && { ...chosen, steps: await pathStepList(db, chosen.id) },
    };
    res.type("html").send(builderPage(view, viewer(res), noteFrom(req)));
  });

  router.post("/lead/positions/:positionId/paths/:tier", signedIn, async (req, res) => {
    const found = await tierILead(req, res, req.params.tier);
    if (!found) return;
    await createPath(db, { positionId: found.position.id, teamId: found.team.id, tier: found.tier });
    res.redirect(303, builderUrl(found.position.id, found.tier));
  });

  router.post("/lead/positions/:positionId/copy-path", signedIn, async (req, res) => {
    const found = await tierILead(req, res, req.body?.tier);
    if (!found) return;
    const sourceId = intParam(req.body?.source);
    if (!sourceId) return notFound(res);
    await copyPath(db, {
      sourceId,
      positionId: found.position.id,
      teamId: found.team.id,
      tier: found.tier,
      how: (stepId) => (req.body[`step_${stepId}`] === "copy" ? "copy" : "use"),
    });
    res.redirect(303, builderUrl(found.position.id, found.tier, "saved"));
  });

  router.post("/lead/paths/:pathId/publish", signedIn, async (req, res) => {
    const path = await pathILead(req, res);
    if (!path) return;
    await publishPath(ctx, path.id);
    res.redirect(303, builderUrl(path.positionId, path.tier, "published"));
  });

  router.post("/lead/paths/:pathId/steps", signedIn, async (req, res) => {
    const path = await pathILead(req, res);
    if (!path) return;
    const mode = req.body?.mode;
    if (mode === "use" || mode === "copy") {
      const stepId = intParam(req.body?.stepId);
      if (!stepId) return notFound(res);
      await reuseStep(db, path, stepId, mode);
    } else {
      await addNewStep(db, path, readStepInput(req.body));
    }
    res.redirect(303, builderUrl(path.positionId, path.tier, "saved"));
  });

  router.post("/lead/paths/:pathId/steps/:stepId", signedIn, async (req, res) => {
    const path = await pathILead(req, res);
    if (!path) return;
    const stepId = intParam(req.params.stepId);
    const action = req.body?.action;
    if (!stepId) return notFound(res);
    if (action === "edit") await editStep(db, path, stepId, readStepInput(req.body));
    else if (action === "up" || action === "down") await moveInPath(db, path, stepId, action);
    else if (action === "checkpoint") await toggleCheckpoint(ctx, path, stepId);
    else if (action === "remove") await removeStep(ctx, path, stepId);
    else return res.sendStatus(400);
    res.redirect(303, builderUrl(path.positionId, path.tier, "saved"));
  });

  return router;
}
