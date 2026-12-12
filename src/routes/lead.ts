import { and, eq, inArray } from "drizzle-orm";
import { Router, type Request, type Response } from "express";
import { currentPerson, requireUser, viewer } from "../auth.ts";
import { addToPosition } from "../demo-people.ts";
import { fullName, ledBy, ledPositionIds } from "../directory.ts";
import { assignPath, getPath, moveForPerson, publishedPaths, type Path } from "../paths.ts";
import { personPaths, signOff, undo, type RewardsContext } from "../rewards.ts";
import { paths as pathTable } from "../schema.ts";
import { positionStatuses, stepViews, type PathView } from "../view.ts";
import { scopesFor } from "../team-paths.ts";
import { signOffPage, teamPage, type TeamSummary } from "../views/lead.ts";
import { intParam, noteFrom, notFound } from "./http.ts";

export function leadRoutes(ctx: RewardsContext): Router {
  const { db, directory } = ctx;
  const router = Router();
  const signedIn = requireUser(directory);

  router.post("/lead/people", signedIn, async (req, res) => {
    const did = await addToPosition(ctx, {
      leadId: currentPerson(res).id, name: req.body?.name, positionId: req.body?.position,
    });
    res.redirect(303, `/lead?note=${did}`);
  });

  router.get("/lead", signedIn, async (req, res) => {
    const me = currentPerson(res).id;
    const mine = await ledBy(directory, me);
    if (!mine.length) return res.sendStatus(403);

    const summaries: TeamSummary[] = [];
    const everyPosition = await directory.positions();
    for (const led of mine) {
      const { team, name, whole, positions } = led;
      const shown = new Set(positions.map((p) => p.id));
      const live = positions.length
        ? await db.select().from(pathTable)
            .where(and(inArray(pathTable.positionId, positions.map((p) => p.id)), eq(pathTable.archived, false)))
        : [];
      const members: TeamSummary["members"] = [];
      for (const id of team.memberIds) {
        const person = await directory.person(id);
        if (!person) continue;
        const cells: TeamSummary["members"][number]["cells"] = new Map();
        for (const status of await positionStatuses(ctx, id)) {
          if (!shown.has(status.positionId)) continue;
          const ahead = status.paths.filter((path) => path.tier > status.tier).sort((a, b) => a.tier - b.tier)[0];
          cells.set(status.positionId, {
            tier: status.tier,
            status: status.status,
            next: ahead && {
              tier: ahead.tier,
              done: ahead.steps.filter((s) => s.status === "done" || s.status === "expiring").length,
              total: ahead.steps.length,
            },
          });
        }
        const held = (await directory.positionsOf(id)).filter((p) => shown.has(p.id));
        if (!whole && !held.length) continue; // on the team, but not in this part of it
        members.push({ person, cells, positions: held });
      }
      summaries.push({
        team,
        title: name,
        scopes: scopesFor(led, everyPosition),
        members: members.sort((a, b) => a.person.firstName.localeCompare(b.person.firstName)),
        positions: positions.map((position) => ({
          position,
          tiers: [1, 2, 3, 4, 5].map((tier) => {
            const path = live.find((p) => p.positionId === position.id && p.tier === tier);
            return path && (path.publishedAt ? "published" : "draft");
          }),
        })),
      });
    }
    // Names to suggest in "Add someone".
    const ids = new Set((await directory.teams()).flatMap((t) => t.memberIds));
    const names = (await Promise.all([...ids].map((id) => directory.person(id))))
      .flatMap((p) => (p ? [fullName(p)] : []))
      .sort();
    res.type("html").send(teamPage(summaries, names, viewer(res), noteFrom(req)));
  });

  router.get("/lead/people/:personId/positions/:positionId", signedIn, async (req, res) => {
    const person = await directory.person(String(req.params.personId));
    const position = (await directory.positions()).find((p) => p.id === req.params.positionId);
    if (!person || !position) return notFound(res);
    const me = currentPerson(res).id;
    const mine = await ledBy(directory, me);
    const myPositions = new Set(mine.flatMap((l) => l.positions.map((p) => p.id)));
    if (!myPositions.has(position.id)) return res.sendStatus(403);

    const teams = await directory.teams();
    const led = new Set(mine.filter((l) => l.whole).map((l) => l.team.id));
    const held = (await directory.positionsOf(person.id)).map((p) => p.id);
    const theirs = (await personPaths(db, person.id, held)).filter((p) => p.positionId === position.id);
    const views: PathView[] = [];
    for (const path of theirs) {
      views.push({
        id: path.id, tier: path.tier, teamId: path.teamId, positionId: path.positionId,
        steps: await stepViews(ctx, person.id, path.id),
      });
    }
    const assignable = held.includes(position.id)
      ? (await publishedPaths(db)).filter(
          (p) => p.positionId === position.id && p.tier > 1 && !theirs.some((t) => t.id === p.id),
        )
      : [];

    res.type("html").send(signOffPage({
      person,
      position,
      status: (await positionStatuses(ctx, person.id)).find((s) => s.positionId === position.id),
      teamName: teams.find((t) => t.id === position.teamId)?.name ?? "",
      paths: views,
      assignable,
      self: person.id === me,
      canUndo: (step) => Boolean(step.signed && (led.has(step.signed.teamId) || led.has(step.ownerTeamId) ||
        step.signed.teamId === position.teamId)), // they lead this position, checked above
    }, viewer(res), noteFrom(req)));
  });

  /** The path and person in the address, or undefined after answering 404. */
  async function target(req: Request, res: Response) {
    const pathId = intParam(req.params.pathId);
    const path = pathId ? await getPath(db, pathId) : undefined;
    const person = await directory.person(String(req.params.personId));
    if (!path?.publishedAt || !person) return void notFound(res);
    return { path, person };
  }

  /** The same, for actions only the path's own leads may take. */
  async function targetILead(req: Request, res: Response) {
    const found = await target(req, res);
    if (!found) return;
    if (!(await ledPositionIds(directory, currentPerson(res).id)).has(found.path.positionId)) return void res.sendStatus(403);
    return found;
  }

  const back = (res: Response, personId: string, path: Path, note: string) =>
    res.redirect(303, `/lead/people/${personId}/positions/${path.positionId}?note=${note}`);

  const base = "/lead/people/:personId/paths/:pathId";

  router.post(`${base}/steps/:stepId/sign`, signedIn, async (req, res) => {
    const found = await targetILead(req, res);
    if (!found) return;
    const stepId = intParam(req.params.stepId);
    if (!stepId) return notFound(res);
    const { rewardId } = await signOff(ctx, {
      personId: found.person.id, pathId: found.path.id, stepId, signerId: currentPerson(res).id,
    });
    back(res, found.person.id, found.path, rewardId ? "signed" : "unchanged");
  });

  // A shared step's owning team may undo too, so this checks inside `undo`, not against the path's team.
  router.post(`${base}/steps/:stepId/undo`, signedIn, async (req, res) => {
    const found = await target(req, res);
    if (!found) return;
    const stepId = intParam(req.params.stepId);
    if (!stepId) return notFound(res);
    await undo(ctx, { personId: found.person.id, stepId, undoneBy: currentPerson(res).id });
    if (!(await ledPositionIds(directory, currentPerson(res).id)).has(found.path.positionId)) return res.redirect(303, "/lead");
    back(res, found.person.id, found.path, "undone");
  });

  router.post(`${base}/assign`, signedIn, async (req, res) => {
    const found = await targetILead(req, res);
    if (!found) return;
    await assignPath(ctx, { personId: found.person.id, pathId: found.path.id, assignedBy: currentPerson(res).id });
    back(res, found.person.id, found.path, "assigned");
  });

  router.post(`${base}/order`, signedIn, async (req, res) => {
    const found = await targetILead(req, res);
    if (!found) return;
    const stepId = intParam(req.body?.stepId);
    const move = req.body?.move;
    if (!stepId || !["up", "down", "last"].includes(move)) return res.sendStatus(400);
    await moveForPerson(ctx, { personId: found.person.id, pathId: found.path.id, stepId, move });
    back(res, found.person.id, found.path, "moved");
  });

  return router;
}
