// What the screens show. A volunteer sees XP, checkpoints, cards, awards and extras only from opened
// rewards; leaders see sign-offs and tiers straight away.

import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "./db.ts";
import { currentStreak, monthName, monthOf, monthSoFar, snowflakes, streakAtRisk, weekOf } from "./rhythm.ts";
import { positionSets, type PositionSet } from "./sets.ts";
import { fullName, type Directory, type Person, type Position, type Team } from "./directory.ts";
import {
  AWARDS, evaluate, levelFor, levelStart, openedXp, orderedSteps, personPaths, stepStatus,
  type AwardKind, type RewardsContext, type StepStatus,
} from "./rewards.ts";
import {
  awards, cards, cardSettings, checkins, checkpoints, completions, paths, rewards, type Category, type Extra,
} from "./schema.ts";

export type StepView = {
  id: number;
  title: string;
  category: Category;
  instructions: string;
  ownerTeamId: string;
  checkpoint: boolean;
  status: StepStatus;
  signed?: { by: string; teamId: string; at: Date };
};

export type PathView = { id: number; tier: number; teamId: string; positionId: string; steps: StepView[] };

export type CardView = {
  positionId: string;
  positionName: string;
  teamId: string;
  teamName: string;
  /** Highest tier shown; 0 is "In training". */
  tier: number;
  faded: boolean;
  frame: string | null;
  shareToken: string | null;
  /** The next tier to work on. `steps` is undefined when a lead still has to assign it. */
  next?: { tier: number; done: number; total: number; assigned: boolean };
};

export type PersonView = {
  person: Person;
  teams: string[];
  cards: CardView[];
  sets: PositionSet[];
  paths: PathView[];
  nextStep?: { positionId: string; positionName: string; tier: number; step: StepView };
  waiting: number[];
  xp: number;
  level: number;
  levelStart: number;
  nextLevelStart: number;
  awards: string[];
  extras: Extra[];
  checkpoints: Set<string>;
  streak: number;
  /** Which of this week's two check-ins are done. */
  week: { served: boolean; attended: boolean };
  streakAtRisk: boolean;
  month: { name: string; served: boolean; attended: boolean };
  /** Months that earned a snowflake, like "November 2026", newest first. */
  snowflakes: string[];
};

const isDone = (status: StepStatus) => status === "done" || status === "expiring";

async function lookups(directory: Directory) {
  const teams = await directory.teams();
  const positions = await directory.positions();
  return {
    team: new Map<string, Team>(teams.map((t) => [t.id, t])),
    position: new Map<string, Position>(positions.map((p) => [p.id, p])),
    teams,
  };
}

/** Steps of one path for one person, with who signed each. */
export async function stepViews(ctx: RewardsContext, personId: string, pathId: number): Promise<StepView[]> {
  const now = ctx.now?.() ?? new Date();
  const done = new Map(
    (await ctx.db.select().from(completions).where(eq(completions.personId, personId))).map((c) => [c.stepId, c]),
  );
  const views: StepView[] = [];
  for (const step of await orderedSteps(ctx.db, personId, pathId)) {
    const completion = done.get(step.id);
    const signer = completion && (await ctx.directory.person(completion.signedBy));
    views.push({
      id: step.id,
      title: step.title,
      category: step.category,
      instructions: step.instructions,
      ownerTeamId: step.ownerTeamId,
      checkpoint: step.checkpoint,
      status: stepStatus(completion, step.validMonths, now),
      signed: completion && {
        by: signer ? fullName(signer) : "A lead",
        teamId: completion.signedTeamId,
        at: completion.signedAt,
      },
    });
  }
  return views;
}

const publishedFor = (db: Db, positionIds: string[]) =>
  positionIds.length
    ? db.select().from(paths)
        .where(and(inArray(paths.positionId, positionIds), eq(paths.archived, false), isNotNull(paths.publishedAt)))
        .orderBy(asc(paths.tier))
    : Promise.resolve([]);

/** Whether any step behind the card tiers given has expired. */
async function anyExpired(ctx: RewardsContext, personId: string, positionId: string, tiers: number[]) {
  for (const path of await publishedFor(ctx.db, [positionId])) {
    if (!tiers.includes(path.tier)) continue;
    if ((await stepViews(ctx, personId, path.id)).some((s) => s.status === "expired")) return true;
  }
  return false;
}

const myCardRows = (db: Db, personId: string) =>
  db.select({ positionId: cards.positionId, tier: cards.tier, openedAt: rewards.openedAt })
    .from(cards)
    .innerJoin(rewards, eq(rewards.id, cards.rewardId))
    .where(eq(cards.personId, personId));

export async function personView(ctx: RewardsContext, person: Person): Promise<PersonView> {
  const { db, directory } = ctx;
  const now = ctx.now?.() ?? new Date();
  await evaluate(ctx, person.id); // pays out anything a path change made them due

  const { team, position, teams } = await lookups(directory);
  const held = (await directory.positionsOf(person.id)).map((p) => p.id);
  const mine = await personPaths(db, person.id, held);
  const earned = await myCardRows(db, person.id);
  const settings = new Map(
    (await db.select().from(cardSettings).where(eq(cardSettings.personId, person.id))).map((s) => [s.positionId, s]),
  );

  const positionIds = [...new Set([...mine.map((p) => p.positionId), ...earned.map((c) => c.positionId)])];
  const published = await publishedFor(db, positionIds);
  // Their own paths, plus the history behind cards from a team they've since left.
  const theirs = published.filter((p) =>
    mine.some((m) => m.id === p.id) || earned.some((c) => c.positionId === p.positionId && c.tier === p.tier && c.openedAt));

  const pathViews: PathView[] = [];
  for (const path of theirs) {
    pathViews.push({
      id: path.id, tier: path.tier, teamId: path.teamId, positionId: path.positionId,
      steps: await stepViews(ctx, person.id, path.id),
    });
  }

  const cardViews: CardView[] = [];
  for (const positionId of positionIds) {
    const found = position.get(positionId);
    if (!found) continue;
    const rows = earned.filter((c) => c.positionId === positionId);
    const openedTiers = rows.filter((c) => c.openedAt).map((c) => c.tier);
    const tier = Math.max(0, ...openedTiers);
    const nextPath = published.find((p) => p.positionId === positionId && !openedTiers.includes(p.tier) && p.tier > tier);
    const nextView = nextPath && pathViews.find((p) => p.id === nextPath.id);
    cardViews.push({
      positionId,
      positionName: found.name,
      teamId: found.teamId,
      teamName: team.get(found.teamId)?.name ?? "",
      tier,
      faded: tier > 0 && (await anyExpired(ctx, person.id, positionId, rows.map((c) => c.tier))),
      frame: settings.get(positionId)?.frame ?? null,
      shareToken: settings.get(positionId)?.shareToken ?? null,
      next: nextPath && {
        tier: nextPath.tier,
        assigned: Boolean(nextView),
        done: nextView?.steps.filter((s) => isDone(s.status)).length ?? 0,
        total: nextView?.steps.length ?? 0,
      },
    });
  }

  const nextStep = pathViews
    .flatMap((p) => p.steps.map((step) => ({ positionId: p.positionId, tier: p.tier, step })))
    .filter(({ step }) => !isDone(step.status))
    .sort((a, b) => a.tier - b.tier)[0];

  const unopened = await db.select().from(rewards)
    .where(and(eq(rewards.personId, person.id), isNull(rewards.openedAt)))
    .orderBy(asc(rewards.id));
  const opened = await db.select().from(rewards)
    .where(and(eq(rewards.personId, person.id), isNotNull(rewards.openedAt)))
    .orderBy(asc(rewards.openedAt));
  const openedIds = new Set(opened.map((r) => r.id));
  const myAwards = await db.select().from(awards).where(eq(awards.personId, person.id));
  const reached = await db.select().from(checkpoints).where(eq(checkpoints.personId, person.id));
  const mineByWeek = await db.select().from(checkins).where(eq(checkins.personId, person.id));
  const weeks = mineByWeek.map((c) => c.week);
  const thisWeek = weekOf(now);
  const thisMonth = monthOf(thisWeek);
  const today = mineByWeek.find((c) => c.week === thisWeek);

  const xp = await openedXp(db, person.id);
  const level = levelFor(xp);
  return {
    person,
    teams: teams.filter((t) => t.memberIds.includes(person.id)).map((t) => t.name),
    cards: cardViews,
    sets: positionSets([...position.values()], (id) => team.get(id)?.name ?? "",
      new Map(cardViews.map((c) => [c.positionId, { tier: c.tier, lapsed: c.faded }]))),
    paths: pathViews,
    nextStep: nextStep && { ...nextStep, positionName: position.get(nextStep.positionId)?.name ?? "" },
    waiting: unopened.map((r) => r.id),
    xp,
    level,
    levelStart: levelStart(level),
    nextLevelStart: levelStart(level + 1),
    awards: myAwards.filter((a) => openedIds.has(a.rewardId)).map((a) => AWARDS[a.kind as AwardKind]),
    extras: opened.flatMap((r) => (r.extra ? [r.extra] : [])),
    checkpoints: new Set(reached.filter((c) => openedIds.has(c.rewardId)).map((c) => `${c.pathId}:${c.stepId}`)),
    streak: currentStreak(weeks, thisWeek),
    week: { served: Boolean(today?.served), attended: Boolean(today?.attended) },
    streakAtRisk: streakAtRisk(weeks, thisWeek),
    month: { name: monthName(thisMonth), ...monthSoFar(mineByWeek, thisMonth) },
    snowflakes: snowflakes(mineByWeek).reverse().map((m) => `${monthName(m)} ${m.slice(0, 4)}`),
  };
}

export type Status = "Ready" | "In progress" | "Needs refresher";

export type PositionStatus = {
  positionId: string;
  positionName: string;
  teamId: string;
  teamName: string;
  tier: number;
  status: Status;
  paths: PathView[];
};

/** What a leader sees: every position with a path or a card, sealed or not. */
export async function positionStatuses(ctx: RewardsContext, personId: string): Promise<PositionStatus[]> {
  const { team, position } = await lookups(ctx.directory);
  const held = (await ctx.directory.positionsOf(personId)).map((p) => p.id);
  const mine = await personPaths(ctx.db, personId, held);
  const earned = await myCardRows(ctx.db, personId);
  const positionIds = [...new Set([...mine.map((p) => p.positionId), ...earned.map((c) => c.positionId)])];

  const result: PositionStatus[] = [];
  for (const positionId of positionIds) {
    const found = position.get(positionId);
    if (!found) continue;
    const tiers = earned.filter((c) => c.positionId === positionId).map((c) => c.tier);
    const views: PathView[] = [];
    // The person's own paths, plus any behind a card (they may have left the team).
    for (const path of await publishedFor(ctx.db, [positionId])) {
      if (!tiers.includes(path.tier) && !mine.some((p) => p.id === path.id)) continue;
      views.push({
        id: path.id, tier: path.tier, teamId: path.teamId, positionId,
        steps: await stepViews(ctx, personId, path.id),
      });
    }
    const lapsed = views.some((p) => tiers.includes(p.tier) && p.steps.some((s) => s.status === "expired"));
    result.push({
      positionId,
      positionName: found.name,
      teamId: found.teamId,
      teamName: team.get(found.teamId)?.name ?? "",
      tier: Math.max(0, ...tiers),
      status: lapsed ? "Needs refresher" : tiers.length ? "Ready" : "In progress",
      paths: views,
    });
  }
  return result;
}
