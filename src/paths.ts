// Changing paths: assigning tiers, reordering for one person, and building, copying and sharing steps.
// Who may do each of these is checked by the routes.

import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import type { Db } from "./db.ts";
import { CATEGORY_XP, evaluate, orderedSteps, personPaths, RuleError, type RewardsContext } from "./rewards.ts";
import { assignments, completions, paths, pathSteps, stepOrder, steps, type Category } from "./schema.ts";

export type Path = typeof paths.$inferSelect;
export type Step = typeof steps.$inferSelect;
export type StepInput = { title: string; category: Category; instructions: string; validMonths: number | null };

export async function getPath(db: Db, pathId: number): Promise<Path | undefined> {
  const [path] = await db.select().from(paths).where(and(eq(paths.id, pathId), eq(paths.archived, false)));
  return path;
}

/** The one live path (published or draft) for a position and tier. */
export async function livePath(db: Db, positionId: string, tier: number): Promise<Path | undefined> {
  const [path] = await db.select().from(paths)
    .where(and(eq(paths.positionId, positionId), eq(paths.tier, tier), eq(paths.archived, false)));
  return path;
}

/** A path's steps in the path's own order. */
export async function pathStepList(db: Db, pathId: number) {
  const rows = await db.select().from(pathSteps)
    .innerJoin(steps, eq(steps.id, pathSteps.stepId))
    .where(and(eq(pathSteps.pathId, pathId), eq(steps.archived, false)))
    .orderBy(asc(pathSteps.position), asc(steps.id));
  return rows.map((r) => ({ ...r.steps, checkpoint: r.path_steps.checkpoint }));
}

/** Give a volunteer a Silver, Gold, Emerald or Diamond path. */
export async function assignPath(
  ctx: RewardsContext,
  { personId, pathId, assignedBy }: { personId: string; pathId: number; assignedBy: string },
): Promise<void> {
  const path = await getPath(ctx.db, pathId);
  if (!path?.publishedAt) throw new RuleError("Only a published path can be assigned.");
  if (path.tier < 2) throw new RuleError("Everyone in the position already has the Bronze path.");
  const held = await ctx.directory.positionsOf(personId);
  if (!held.some((p) => p.id === path.positionId)) throw new RuleError("They don't serve in that position.");
  await ctx.db.insert(assignments).values({ personId, pathId, assignedBy }).onConflictDoNothing();
  await evaluate(ctx, personId);
}

/** Move a step for one person. Nothing is waived; the step just comes earlier or later. */
export async function moveForPerson(
  ctx: RewardsContext,
  { personId, pathId, stepId, move }: { personId: string; pathId: number; stepId: number; move: "up" | "down" | "last" },
): Promise<void> {
  const held = (await ctx.directory.positionsOf(personId)).map((p) => p.id);
  if (!(await personPaths(ctx.db, personId, held)).some((p) => p.id === pathId)) {
    throw new RuleError("That path isn't one of this person's.");
  }
  const order = (await orderedSteps(ctx.db, personId, pathId)).map((s) => s.id);
  const from = order.indexOf(stepId);
  if (from < 0) throw new RuleError("That step isn't in this path.");
  order.splice(from, 1);
  const to = move === "last" ? order.length : move === "up" ? Math.max(from - 1, 0) : from + 1;
  order.splice(to, 0, stepId);

  await ctx.db.transaction(async (tx) => {
    await tx.delete(stepOrder).where(and(eq(stepOrder.personId, personId), eq(stepOrder.pathId, pathId)));
    await tx.insert(stepOrder).values(order.map((id, position) => ({ personId, pathId, stepId: id, position })))
      .onConflictDoNothing();
  });
  await evaluate(ctx, personId);
}

/** A change to a published path can finish someone's card, so check everyone with progress on it. */
async function evaluatePeopleOn(ctx: RewardsContext, pathId: number): Promise<void> {
  const ids = (await pathStepList(ctx.db, pathId)).map((s) => s.id);
  if (!ids.length) return;
  const people = await ctx.db.selectDistinct({ personId: completions.personId }).from(completions)
    .where(inArray(completions.stepId, ids));
  for (const { personId } of people) await evaluate(ctx, personId);
}

export async function createPath(
  db: Db,
  { positionId, teamId, tier }: { positionId: string; teamId: string; tier: number },
): Promise<number> {
  if (!Number.isInteger(tier) || tier < 1 || tier > 5) throw new RuleError("A tier is 1 to 5.");
  const [created] = await db.insert(paths).values({ positionId, teamId, tier }).onConflictDoNothing().returning();
  return created?.id ?? (await livePath(db, positionId, tier))!.id;
}

/** One-way: a published path can be edited but not hidden again. */
export async function publishPath(ctx: RewardsContext, pathId: number): Promise<void> {
  if (!(await pathStepList(ctx.db, pathId)).length) throw new RuleError("Add at least one step before publishing.");
  await ctx.db.update(paths).set({ publishedAt: ctx.now?.() ?? new Date() }).where(eq(paths.id, pathId));
  await evaluatePeopleOn(ctx, pathId);
}

/** Check what a leader typed into the step form. */
export function readStepInput(body: Record<string, unknown> | undefined): StepInput {
  const value = (name: string) => String(body?.[name] ?? "").trim();
  const title = value("title");
  const category = value("category");
  const instructions = value("instructions");
  const months = value("validMonths");
  if (!title || title.length > 120) throw new RuleError("A step needs a title of up to 120 characters.");
  if (!Object.hasOwn(CATEGORY_XP, category)) throw new RuleError("Pick a category.");
  if (instructions.length > 2000) throw new RuleError("Keep the instructions under 2000 characters.");
  if (months && !/^([1-9]|[1-5]\d|60)$/.test(months)) throw new RuleError("Months must be a whole number from 1 to 60.");
  return { title, category: category as Category, instructions, validMonths: months ? Number(months) : null };
}

async function link(db: Db, pathId: number, stepId: number, checkpoint = false): Promise<void> {
  const list = await db.select().from(pathSteps).where(eq(pathSteps.pathId, pathId));
  const position = Math.max(-1, ...list.map((l) => l.position)) + 1;
  await db.insert(pathSteps).values({ pathId, stepId, position, checkpoint }).onConflictDoNothing();
}

export async function addNewStep(db: Db, path: Path, input: StepInput): Promise<void> {
  const [step] = await db.insert(steps).values({ ...input, ownerTeamId: path.teamId }).returning();
  await link(db, path.id, step!.id);
}

/** Steps other leaders can see: those in a published path, plus the team's own. */
export async function reusableSteps(db: Db, teamId: string): Promise<Step[]> {
  const rows = await db.select().from(pathSteps)
    .innerJoin(steps, eq(steps.id, pathSteps.stepId))
    .innerJoin(paths, eq(paths.id, pathSteps.pathId))
    .where(and(eq(steps.archived, false), eq(paths.archived, false)));
  const found = new Map<number, Step>();
  for (const row of rows) {
    if (row.paths.publishedAt || row.steps.ownerTeamId === teamId) found.set(row.steps.id, row.steps);
  }
  return [...found.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** "Use shared" links the same step, so it counts once everywhere. "Make a copy" makes a new one. */
export async function reuseStep(db: Db, path: Path, stepId: number, how: "use" | "copy", checkpoint = false): Promise<void> {
  const source = (await reusableSteps(db, path.teamId)).find((s) => s.id === stepId);
  if (!source) throw new RuleError("That step can't be reused.");
  if (how === "use") return link(db, path.id, stepId, checkpoint);
  const { title, category, instructions, validMonths } = source;
  const [copy] = await db.insert(steps)
    .values({ title, category, instructions, validMonths, ownerTeamId: path.teamId })
    .returning();
  await link(db, path.id, copy!.id, checkpoint);
}

async function inPath(db: Db, path: Path, stepId: number) {
  const list = await pathStepList(db, path.id);
  const index = list.findIndex((s) => s.id === stepId);
  if (index < 0) throw new RuleError("That step isn't in this path.");
  return { list, index, step: list[index]! };
}

/** Only the team that owns a step may change what it says, everywhere it appears. */
export async function editStep(db: Db, path: Path, stepId: number, input: StepInput): Promise<void> {
  const { step } = await inPath(db, path, stepId);
  if (step.ownerTeamId !== path.teamId) throw new RuleError("Only the team that owns this step can edit it.", 403);
  await db.update(steps).set(input).where(eq(steps.id, stepId));
}

export async function moveInPath(db: Db, path: Path, stepId: number, move: "up" | "down"): Promise<void> {
  const { list, index } = await inPath(db, path, stepId);
  const order = list.map((s) => s.id);
  const to = move === "up" ? index - 1 : index + 1;
  if (to < 0 || to >= order.length) return;
  [order[index], order[to]] = [order[to]!, order[index]!];
  for (const [position, id] of order.entries()) {
    await db.update(pathSteps).set({ position }).where(and(eq(pathSteps.pathId, path.id), eq(pathSteps.stepId, id)));
  }
}

export async function toggleCheckpoint(ctx: RewardsContext, path: Path, stepId: number): Promise<void> {
  const { step } = await inPath(ctx.db, path, stepId);
  await ctx.db.update(pathSteps).set({ checkpoint: !step.checkpoint })
    .where(and(eq(pathSteps.pathId, path.id), eq(pathSteps.stepId, stepId)));
  if (path.publishedAt) await evaluatePeopleOn(ctx, path.id);
}

/** Take a step out of this path. It is never deleted: sign-offs stay, and it's archived if unused. */
export async function removeStep(ctx: RewardsContext, path: Path, stepId: number): Promise<void> {
  const { list, step } = await inPath(ctx.db, path, stepId);
  if (path.publishedAt && list.length === 1) throw new RuleError("A published path needs at least one step.");
  await ctx.db.delete(pathSteps).where(and(eq(pathSteps.pathId, path.id), eq(pathSteps.stepId, stepId)));
  const elsewhere = await ctx.db.select().from(pathSteps)
    .where(and(eq(pathSteps.stepId, stepId), ne(pathSteps.pathId, path.id)));
  if (!elsewhere.length && step.ownerTeamId === path.teamId) {
    await ctx.db.update(steps).set({ archived: true }).where(eq(steps.id, stepId));
  }
  if (path.publishedAt) await evaluatePeopleOn(ctx, path.id);
}

/** Every published path, for copying. */
export async function publishedPaths(db: Db): Promise<Path[]> {
  return db.select().from(paths).where(and(eq(paths.archived, false), isNotNull(paths.publishedAt)))
    .orderBy(asc(paths.positionId), asc(paths.tier));
}

/** Start a draft from another path, choosing for each step whether to share it or copy it. */
export async function copyPath(
  db: Db,
  { sourceId, positionId, teamId, tier, how }:
    { sourceId: number; positionId: string; teamId: string; tier: number; how: (stepId: number) => "use" | "copy" },
): Promise<number> {
  const source = await getPath(db, sourceId);
  if (!source || (!source.publishedAt && source.teamId !== teamId)) throw new RuleError("That path can't be copied.");
  return db.transaction(async (transaction) => {
    const tx = transaction as unknown as Db;
    const [path] = await tx.insert(paths).values({ positionId, teamId, tier }).onConflictDoNothing().returning();
    if (!path) throw new RuleError("That tier already has a path.");
    for (const step of await pathStepList(tx, sourceId)) await reuseStep(tx, path, step.id, how(step.id), step.checkpoint);
    return path.id;
  });
}
