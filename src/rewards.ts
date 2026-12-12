// The game's rules: sign-off, XP, checkpoints, card tiers, awards and sealed rewards.
// Written up in specs/001-serve-ready/data-model.md.

import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "./db.ts";
import type { Directory } from "./directory.ts";
import {
  assignments, awards, cards, checkins, checkpoints, completions, paths, pathSteps, rewards, stepOrder, steps,
  xpEvents, type Category, type Extra,
} from "./schema.ts";

export const CATEGORY_XP: Record<Category, number> = {
  orientation: 10,
  shadowing: 20,
  skill: 30,
  safety: 30,
  milestone: 50,
};
export const TIER_NAMES = ["Bronze", "Silver", "Gold", "Emerald", "Diamond"] as const; // tier 1 is Bronze
export const TIER_BONUS = [50, 75, 100, 150, 200] as const;

export const FRAMES = ["Starlight", "Snowfall", "Holly"];
export const STICKERS = ["Candy cane", "Gingerbread volunteer", "Golden headset", "Coffee hero"];
export const NOTES = [
  "Sunday is better with you on the team.",
  "Someone felt welcome because you showed up.",
  "Small jobs, big difference. Thank you!",
];

export const AWARDS = {
  "first-step": "First Step",
  "first-card": "First Card",
  "two-teams": "Two Teams",
  "four-week-streak": "Four-Week Streak",
} as const;
export type AwardKind = keyof typeof AWARDS;

export type RewardsContext = {
  db: Db;
  directory: Directory;
  now?: () => Date;
  /** The cosmetic surprise for a new reward; the default gives one in four. */
  drawExtra?: () => Extra | null;
};

/** A rule said no. The message is safe to show. */
export class RuleError extends Error {}

export type StepStatus = "open" | "done" | "expiring" | "expired";

const EXPIRING_WITHIN = 30 * 24 * 60 * 60 * 1000;

export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  // 31 January plus a month is the end of February, not early March.
  if (result.getUTCDate() !== date.getUTCDate()) result.setUTCDate(0);
  return result;
}

export function stepStatus(completion: { signedAt: Date } | undefined, validMonths: number | null, asOf: Date): StepStatus {
  if (!completion) return "open";
  if (!validMonths) return "done";
  const left = addMonths(completion.signedAt, validMonths).getTime() - asOf.getTime();
  if (left <= 0) return "expired";
  return left <= EXPIRING_WITHIN ? "expiring" : "done";
}

/** Level L starts at 25 × L × (L−1) XP: 0, 50, 150, 300, 500… */
export const levelStart = (level: number) => 25 * level * (level - 1);

export function levelFor(xp: number): number {
  let level = 1;
  while (xp >= levelStart(level + 1)) level++;
  return level;
}

export function drawExtra(random: () => number = Math.random): Extra | null {
  if (random() >= 0.25) return null;
  const pick = (names: string[]) => names[Math.floor(random() * names.length)]!;
  const kind = pick(["frame", "sticker", "note"]) as Extra["kind"];
  return { kind, name: pick({ frame: FRAMES, sticker: STICKERS, note: NOTES }[kind]) };
}

/** The longest run of consecutive check-in weeks. Weeks are their Mondays, as YYYY-MM-DD. */
export function longestStreak(weeks: string[]): number {
  const sorted = [...new Set(weeks)].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((week, i) => {
    const follows = i > 0 && Date.parse(week) - Date.parse(sorted[i - 1]!) === 7 * 24 * 60 * 60 * 1000;
    run = follows ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

const inTransaction = <T>(db: Db, run: (tx: Db) => Promise<T>): Promise<T> =>
  db.transaction((tx) => run(tx as unknown as Db));

const heldPositionIds = async (directory: Directory, personId: string) =>
  (await directory.positionsOf(personId)).map((p) => p.id);

const livePublished = (db: Db) =>
  db.select().from(paths).where(and(eq(paths.archived, false), isNotNull(paths.publishedAt))).orderBy(asc(paths.tier));

/** Published bronze paths for each position held, plus paths a leader assigned. */
export async function personPaths(db: Db, personId: string, held: string[]) {
  const assigned = new Set(
    (await db.select().from(assignments).where(eq(assignments.personId, personId))).map((a) => a.pathId),
  );
  return (await livePublished(db)).filter((p) => (p.tier === 1 && held.includes(p.positionId)) || assigned.has(p.id));
}

/** A path's steps in this person's order (a leader may have moved some). */
export async function orderedSteps(db: Db, personId: string, pathId: number) {
  const rows = await db
    .select()
    .from(pathSteps)
    .innerJoin(steps, eq(steps.id, pathSteps.stepId))
    .where(and(eq(pathSteps.pathId, pathId), eq(steps.archived, false)));
  const moved = new Map(
    (await db.select().from(stepOrder).where(and(eq(stepOrder.personId, personId), eq(stepOrder.pathId, pathId)))).map(
      (o) => [o.stepId, o.position],
    ),
  );
  return rows
    .map(({ steps: step, path_steps: link }) => ({
      ...step,
      checkpoint: link.checkpoint,
      position: moved.get(step.id) ?? link.position,
    }))
    .sort((a, b) => a.position - b.position || a.id - b.id);
}

/** One sealed reward for everything a single action earns, created only if something is new. */
function rewardBucket(ctx: RewardsContext, tx: Db, personId: string) {
  let id: number | undefined;
  return {
    get id() {
      return id;
    },
    async use(): Promise<number> {
      if (id === undefined) {
        const extra = (ctx.drawExtra ?? drawExtra)();
        const [row] = await tx.insert(rewards).values({ personId, extra }).returning();
        id = row!.id;
      }
      return id;
    },
  };
}
type Bucket = ReturnType<typeof rewardBucket>;

async function addXp(tx: Db, bucket: Bucket, personId: string, amount: number, sourceKey: string) {
  await tx.insert(xpEvents).values({ personId, amount, sourceKey, rewardId: await bucket.use() }).onConflictDoNothing();
}

/** Checkpoints first, then card tiers from Bronze up, then awards. Never gives anything twice. */
async function evaluateIn(tx: Db, personId: string, held: string[], asOf: Date, awardedAt: Date, bucket: Bucket) {
  const mine = await personPaths(tx, personId, held);
  const done = new Map(
    (await tx.select().from(completions).where(eq(completions.personId, personId))).map((c) => [c.stepId, c]),
  );
  const complete = (step: { id: number; validMonths: number | null }) => {
    const status = stepStatus(done.get(step.id), step.validMonths, asOf);
    return status === "done" || status === "expiring";
  };

  for (const path of mine) {
    const reached = new Set(
      (await tx.select().from(checkpoints).where(and(eq(checkpoints.personId, personId), eq(checkpoints.pathId, path.id))))
        .map((c) => c.stepId),
    );
    for (const step of await orderedSteps(tx, personId, path.id)) {
      if (!complete(step)) break; // a checkpoint needs every step before it
      if (step.checkpoint && !reached.has(step.id)) {
        await tx.insert(checkpoints)
          .values({ personId, pathId: path.id, stepId: step.id, rewardId: await bucket.use() })
          .onConflictDoNothing();
      }
    }
  }

  const earned = new Set(
    (await tx.select().from(cards).where(eq(cards.personId, personId))).map((c) => `${c.positionId}:${c.tier}`),
  );
  const mineIds = new Set(mine.map((p) => p.id));
  const published = await livePublished(tx);
  for (const positionId of new Set(mine.map((p) => p.positionId))) {
    for (const path of published.filter((p) => p.positionId === positionId)) {
      // An earned tier counts as complete, even if steps were added or have expired since.
      if (earned.has(`${positionId}:${path.tier}`)) continue;
      if (!mineIds.has(path.id)) break; // not assigned
      const list = await orderedSteps(tx, personId, path.id);
      if (!list.length || !list.every(complete)) break;
      await tx.insert(cards)
        .values({ personId, positionId, tier: path.tier, awardedAt, rewardId: await bucket.use() })
        .onConflictDoNothing();
      await addXp(tx, bucket, personId, TIER_BONUS[path.tier - 1]!, `tier:${personId}:${positionId}:${path.tier}`);
    }
  }

  await grantAwards(tx, personId, bucket);
}

async function grantAwards(tx: Db, personId: string, bucket: Bucket) {
  const have = new Set((await tx.select().from(awards).where(eq(awards.personId, personId))).map((a) => a.kind));
  const anyStep = await tx.select().from(completions).where(eq(completions.personId, personId)).limit(1);
  const myCards = await tx.select().from(cards).where(eq(cards.personId, personId));
  const teams = myCards.length
    ? await tx.selectDistinct({ teamId: paths.teamId }).from(paths)
        .where(inArray(paths.positionId, myCards.map((c) => c.positionId)))
    : [];
  const weeks = await tx.select().from(checkins).where(eq(checkins.personId, personId));

  const met: Record<AwardKind, boolean> = {
    "first-step": anyStep.length > 0,
    "first-card": myCards.length > 0,
    "two-teams": teams.length >= 2,
    "four-week-streak": longestStreak(weeks.map((w) => w.week)) >= 4,
  };
  for (const kind of Object.keys(AWARDS) as AwardKind[]) {
    if (met[kind] && !have.has(kind)) {
      await tx.insert(awards).values({ personId, kind, rewardId: await bucket.use() }).onConflictDoNothing();
    }
  }
}

/** Pay out anything a person has earned but not yet received. Returns the new reward's id, if any. */
export async function evaluate(ctx: RewardsContext, personId: string): Promise<number | undefined> {
  const held = await heldPositionIds(ctx.directory, personId);
  const now = ctx.now?.() ?? new Date();
  return inTransaction(ctx.db, async (tx) => {
    const bucket = rewardBucket(ctx, tx, personId);
    await evaluateIn(tx, personId, held, now, now, bucket);
    return bucket.id;
  });
}

/**
 * A leader confirms a step, through one of the person's paths. Whether the signer leads that path's
 * team is checked by the route. `signedAt` backdates the sign-off, for sample data.
 */
export async function signOff(
  ctx: RewardsContext,
  { personId, pathId, stepId, signerId, signedAt }:
    { personId: string; pathId: number; stepId: number; signerId: string; signedAt?: Date },
): Promise<{ rewardId?: number }> {
  if (signerId === personId) throw new RuleError("You can't sign off your own steps.");
  const held = await heldPositionIds(ctx.directory, personId);
  const when = signedAt ?? ctx.now?.() ?? new Date();

  return inTransaction(ctx.db, async (tx) => {
    const path = (await personPaths(tx, personId, held)).find((p) => p.id === pathId);
    if (!path) throw new RuleError("That path isn't one of this person's.");
    const step = (await orderedSteps(tx, personId, pathId)).find((s) => s.id === stepId);
    if (!step) throw new RuleError("That step isn't in this path.");

    // Signing a step twice changes nothing. (Renewing an expired one comes with refreshers, T029.)
    const added = await tx.insert(completions)
      .values({ personId, stepId, signedBy: signerId, signedTeamId: path.teamId, signedAt: when })
      .onConflictDoNothing()
      .returning();
    if (!added.length) return {};

    const bucket = rewardBucket(ctx, tx, personId);
    await addXp(tx, bucket, personId, CATEGORY_XP[step.category], `step:${personId}:${stepId}`);
    // Judged as of the sign-off date, so a backdated sign-off earns what it earned then.
    await evaluateIn(tx, personId, held, when, when, bucket);
    return { rewardId: bucket.id };
  });
}

/** XP the person has seen: only what's in opened rewards. */
export async function openedXp(db: Db, personId: string): Promise<number> {
  const rows = await db
    .select({ amount: xpEvents.amount })
    .from(xpEvents)
    .innerJoin(rewards, eq(rewards.id, xpEvents.rewardId))
    .where(and(eq(xpEvents.personId, personId), isNotNull(rewards.openedAt)));
  return rows.reduce((sum, row) => sum + row.amount, 0);
}

export type OpenedReward = {
  xp: number;
  /** The new XP level, if opening this reward reached one. */
  levelUp: number | null;
  checkpoints: string[];
  cards: { positionId: string; tier: number }[];
  awards: string[];
  extra: Extra | null;
};

/** Unseal one of the person's own rewards. Undefined if it isn't theirs. */
export async function openReward(ctx: RewardsContext, personId: string, rewardId: number): Promise<OpenedReward | undefined> {
  return inTransaction(ctx.db, async (tx) => {
    const mine = and(eq(rewards.id, rewardId), eq(rewards.personId, personId));
    const [reward] = await tx.select().from(rewards).where(mine);
    if (!reward) return undefined;

    const before = await openedXp(tx, personId);
    const unsealed = await tx.update(rewards)
      .set({ openedAt: ctx.now?.() ?? new Date() })
      .where(and(mine, isNull(rewards.openedAt)))
      .returning();
    const after = unsealed.length ? await openedXp(tx, personId) : before;

    const xp = await tx.select().from(xpEvents).where(eq(xpEvents.rewardId, rewardId));
    const reached = await tx.select({ title: steps.title }).from(checkpoints)
      .innerJoin(steps, eq(steps.id, checkpoints.stepId))
      .where(eq(checkpoints.rewardId, rewardId));
    const won = await tx.select().from(cards).where(eq(cards.rewardId, rewardId)).orderBy(asc(cards.tier));
    const earned = await tx.select().from(awards).where(eq(awards.rewardId, rewardId));

    return {
      xp: xp.reduce((sum, e) => sum + e.amount, 0),
      levelUp: levelFor(after) > levelFor(before) ? levelFor(after) : null,
      checkpoints: reached.map((c) => c.title),
      cards: won.map((c) => ({ positionId: c.positionId, tier: c.tier })),
      awards: earned.map((a) => AWARDS[a.kind as AwardKind]),
      extra: reward.extra,
    };
  });
}
