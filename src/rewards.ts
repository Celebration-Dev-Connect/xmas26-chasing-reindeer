// The game's rules: sign-off, XP, checkpoints, card tiers, awards and sealed rewards.
// Written up in specs/001-serve-ready/data-model.md.

import { and, asc, eq, inArray, isNotNull, isNull, like, sql } from "drizzle-orm";
import type { Db } from "./db.ts";
import type { Directory } from "./directory.ts";
import {
  assignments, awards, cards, cardSettings, checkins, checkpoints, completions, paths, pathSteps, rewards, stepOrder,
  steps, xpEvents, type Category, type Extra,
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
export const RENEWAL_XP = 10;
export const CHECK_IN_XP = 5;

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

/** A rule said no. The message is safe to show, and `status` is the answer to give. */
export class RuleError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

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

/** The Monday (YYYY-MM-DD) of the Monday–Sunday week a moment falls in, on Edmonton's calendar. */
export function weekOf(date: Date): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/** Consecutive weeks up to now. This week not being checked in yet doesn't break it. */
export function currentStreak(weeks: string[], thisWeek: string): number {
  const have = new Set(weeks);
  const back = (week: string) => new Date(Date.parse(week) - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  let week = have.has(thisWeek) ? thisWeek : back(thisWeek);
  let streak = 0;
  for (; have.has(week); week = back(week)) streak++;
  return streak;
}

/**
 * A transaction that changes one person's progress. They queue per person, so a double tap or two page
 * loads at once can't pay twice, fail, or leave an empty reward behind.
 */
const forPerson = <T>(db: Db, personId: string, run: (tx: Db) => Promise<T>): Promise<T> =>
  db.transaction(async (transaction) => {
    const tx = transaction as unknown as Db;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${personId}))`);
    return run(tx);
  });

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

async function awardsMet(tx: Db, personId: string): Promise<Record<AwardKind, boolean>> {
  const anyStep = await tx.select().from(completions).where(eq(completions.personId, personId)).limit(1);
  const myCards = await tx.select().from(cards).where(eq(cards.personId, personId));
  const teams = myCards.length
    ? await tx.selectDistinct({ teamId: paths.teamId }).from(paths)
        .where(inArray(paths.positionId, myCards.map((c) => c.positionId)))
    : [];
  const weeks = await tx.select().from(checkins).where(eq(checkins.personId, personId));

  return {
    "first-step": anyStep.length > 0,
    "first-card": myCards.length > 0,
    "two-teams": teams.length >= 2,
    "four-week-streak": longestStreak(weeks.map((w) => w.week)) >= 4,
  };
}

async function grantAwards(tx: Db, personId: string, bucket: Bucket) {
  const have = new Set((await tx.select().from(awards).where(eq(awards.personId, personId))).map((a) => a.kind));
  const met = await awardsMet(tx, personId);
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
  return forPerson(ctx.db, personId, async (tx) => {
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

  return forPerson(ctx.db, personId, async (tx) => {
    const path = (await personPaths(tx, personId, held)).find((p) => p.id === pathId);
    if (!path) throw new RuleError("That path isn't one of this person's.");
    const step = (await orderedSteps(tx, personId, pathId)).find((s) => s.id === stepId);
    if (!step) throw new RuleError("That step isn't in this path.");

    const mine = and(eq(completions.personId, personId), eq(completions.stepId, stepId));
    const [existing] = await tx.select().from(completions).where(mine);
    // Signing a step again changes nothing unless it has expired or is about to.
    if (existing && stepStatus(existing, step.validMonths, when) === "done") return {};

    const signature = { signedBy: signerId, signedTeamId: path.teamId, signedAt: when };
    const bucket = rewardBucket(ctx, tx, personId);
    if (existing) {
      await tx.update(completions).set(signature).where(mine);
      await addXp(tx, bucket, personId, RENEWAL_XP, `renew:${personId}:${stepId}:${existing.signedAt.toISOString()}`);
    } else {
      await tx.insert(completions).values({ personId, stepId, ...signature });
      await addXp(tx, bucket, personId, CATEGORY_XP[step.category], `step:${personId}:${stepId}`);
    }
    // Judged as of the sign-off date, so a backdated sign-off earns what it earned then.
    await evaluateIn(tx, personId, held, when, when, bucket);
    return { rewardId: bucket.id };
  });
}

/**
 * Take back a sign-off and everything that depended on it, on every team's paths. Allowed for leaders
 * of the team that signed it, or of the team that owns the step.
 */
export async function undo(
  ctx: RewardsContext,
  { personId, stepId, undoneBy }: { personId: string; stepId: number; undoneBy: string },
): Promise<void> {
  const teams = await ctx.directory.teams();
  const leads = (teamId: string) => teams.find((t) => t.id === teamId)?.leaderIds.includes(undoneBy) ?? false;

  await forPerson(ctx.db, personId, async (tx) => {
    const done = and(eq(completions.personId, personId), eq(completions.stepId, stepId));
    const [completion] = await tx.select().from(completions).where(done);
    if (!completion) return;
    const [step] = await tx.select().from(steps).where(eq(steps.id, stepId));
    if (!leads(completion.signedTeamId) && !leads(step!.ownerTeamId)) {
      // Or someone who leads just one of the positions that team signed it for.
      const theirs = teams.flatMap((t) => (t.positionLeads ?? [])
        .filter((l) => l.personId === undoneBy && t.id === completion.signedTeamId)
        .flatMap((l) => l.positionIds));
      const inTheirs = theirs.length
        ? await tx.select().from(pathSteps).innerJoin(paths, eq(paths.id, pathSteps.pathId))
            .where(and(eq(pathSteps.stepId, stepId), inArray(paths.positionId, theirs)))
        : [];
      if (!inTheirs.length) {
        throw new RuleError("Only the team that signed this off, or the team that owns the step, can undo it.", 403);
      }
    }

    const renewalKey = `renew:${personId}:${stepId}:%`;
    const renewed = (await tx.select().from(xpEvents).where(like(xpEvents.sourceKey, renewalKey))).length > 0;
    const containing = await tx
      .select({ pathId: paths.id, positionId: paths.positionId, tier: paths.tier })
      .from(pathSteps)
      .innerJoin(paths, eq(paths.id, pathSteps.pathId))
      .where(eq(pathSteps.stepId, stepId));

    // Checkpoints at or after this step, in the person's order.
    for (const reached of await tx.select().from(checkpoints).where(eq(checkpoints.personId, personId))) {
      if (!containing.some((p) => p.pathId === reached.pathId)) continue;
      const order = (await orderedSteps(tx, personId, reached.pathId)).map((s) => s.id);
      if (order.indexOf(stepId) <= order.indexOf(reached.stepId)) {
        await tx.delete(checkpoints).where(and(
          eq(checkpoints.personId, personId), eq(checkpoints.pathId, reached.pathId), eq(checkpoints.stepId, reached.stepId),
        ));
      }
    }

    // Cards that used this step, and every higher tier of the same position.
    const mine = await tx.select().from(cards).where(eq(cards.personId, personId));
    for (const positionId of new Set(containing.map((p) => p.positionId))) {
      const used = mine.filter((c) =>
        c.positionId === positionId &&
        containing.some((p) => p.positionId === positionId && p.tier === c.tier) &&
        (renewed || completion.signedAt <= c.awardedAt));
      if (!used.length) continue;
      const lowest = Math.min(...used.map((c) => c.tier));
      for (const card of mine.filter((c) => c.positionId === positionId && c.tier >= lowest)) {
        await tx.delete(cards).where(and(
          eq(cards.personId, personId), eq(cards.positionId, positionId), eq(cards.tier, card.tier),
        ));
        await tx.delete(xpEvents).where(eq(xpEvents.sourceKey, `tier:${personId}:${positionId}:${card.tier}`));
      }
    }

    await tx.delete(completions).where(done);
    await tx.delete(xpEvents).where(eq(xpEvents.sourceKey, `step:${personId}:${stepId}`));
    await tx.delete(xpEvents).where(like(xpEvents.sourceKey, renewalKey));

    const met = await awardsMet(tx, personId);
    for (const kind of Object.keys(AWARDS) as AwardKind[]) {
      if (!met[kind]) await tx.delete(awards).where(and(eq(awards.personId, personId), eq(awards.kind, kind)));
    }
    await tidyUp(tx, personId);
  });
}

/** After an undo: drop rewards with nothing left in them, and sharing or frames that no longer apply. */
async function tidyUp(tx: Db, personId: string) {
  const used = new Set<number>();
  for (const table of [xpEvents, checkpoints, cards, awards]) {
    const rows = await tx.select({ rewardId: table.rewardId }).from(table).where(eq(table.personId, personId));
    for (const row of rows) used.add(row.rewardId);
  }
  const mine = await tx.select().from(rewards).where(eq(rewards.personId, personId));
  for (const reward of mine) {
    if (!used.has(reward.id)) await tx.delete(rewards).where(eq(rewards.id, reward.id));
  }

  const opened = new Set(mine.filter((r) => r.openedAt && used.has(r.id)).map((r) => r.id));
  const shown = new Set(
    (await tx.select().from(cards).where(eq(cards.personId, personId)))
      .filter((c) => opened.has(c.rewardId))
      .map((c) => c.positionId),
  );
  const frames = new Set(mine.filter((r) => opened.has(r.id) && r.extra?.kind === "frame").map((r) => r.extra!.name));
  for (const setting of await tx.select().from(cardSettings).where(eq(cardSettings.personId, personId))) {
    await tx.update(cardSettings)
      .set({
        shareToken: shown.has(setting.positionId) ? setting.shareToken : null,
        frame: setting.frame && frames.has(setting.frame) ? setting.frame : null,
      })
      .where(and(eq(cardSettings.personId, personId), eq(cardSettings.positionId, setting.positionId)));
  }
}

/** "I served this week." Counts once per week; a repeat returns nothing. */
export async function checkIn(ctx: RewardsContext, personId: string): Promise<{ rewardId?: number }> {
  const week = weekOf(ctx.now?.() ?? new Date());
  return forPerson(ctx.db, personId, async (tx) => {
    const added = await tx.insert(checkins).values({ personId, week }).onConflictDoNothing().returning();
    if (!added.length) return {};
    const bucket = rewardBucket(ctx, tx, personId);
    await addXp(tx, bucket, personId, CHECK_IN_XP, `checkin:${personId}:${week}`);
    await grantAwards(tx, personId, bucket);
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
  return forPerson(ctx.db, personId, async (tx) => {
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
