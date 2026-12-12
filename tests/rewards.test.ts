import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openDb } from "../src/db.ts";
import {
  addMonths, checkIn, currentStreak, evaluate, levelFor, longestStreak, openedXp, openReward, RuleError, signOff,
  stepStatus, undo, weekOf, type RewardsContext,
} from "../src/rewards.ts";
import { snowflakes, streakAtRisk } from "../src/rhythm.ts";
import * as schema from "../src/schema.ts";
import { fakeDirectory, FAKE_PEOPLE, FAKE_POSITIONS, FAKE_TEAMS } from "./fake-directory.ts";
import { rankFor } from "../src/views/level.ts";

const { volunteer, filmLead, productionLead } = FAKE_PEOPLE;
const { camera3, audio } = FAKE_POSITIONS;
const { film, production } = FAKE_TEAMS;

let opened: Awaited<ReturnType<typeof openDb>>;
let ctx: RewardsContext;

beforeAll(async () => {
  opened = await openDb(undefined, "memory://");
  ctx = { db: opened.db, directory: fakeDirectory(), drawExtra: () => null };
});
afterAll(() => opened.close());
beforeEach(async () => {
  for (const table of [schema.paths, schema.steps, schema.pathSteps, schema.assignments, schema.stepOrder,
    schema.completions, schema.cards, schema.cardSettings, schema.checkpoints, schema.xpEvents, schema.rewards, schema.awards, schema.checkins]) {
    await opened.db.delete(table);
  }
});

async function step(category: schema.Category = "skill", validMonths?: number) {
  const [row] = await ctx.db.insert(schema.steps)
    .values({ ownerTeamId: film, title: `A ${category} step`, category, validMonths }).returning();
  return row!.id;
}

async function path(positionId: string, tier: number, stepIds: number[], { draft = false, checkpoint = [] as number[] } = {}) {
  const teamId = positionId === camera3 ? film : production;
  const [row] = await ctx.db.insert(schema.paths)
    .values({ positionId, teamId, tier, publishedAt: draft ? null : new Date() }).returning();
  await addSteps(row!.id, stepIds, checkpoint);
  return row!.id;
}

async function addSteps(pathId: number, stepIds: number[], checkpoint: number[] = [], from = 0) {
  for (const [i, stepId] of stepIds.entries()) {
    await ctx.db.insert(schema.pathSteps)
      .values({ pathId, stepId, position: from + i, checkpoint: checkpoint.includes(stepId) });
  }
}

const assign = (pathId: number) => ctx.db.insert(schema.assignments).values({ personId: volunteer, pathId, assignedBy: filmLead });

const sign = (pathId: number, stepId: number, signedAt?: Date) =>
  signOff(ctx, { personId: volunteer, pathId, stepId, signerId: filmLead, signedAt });

const tiers = async (positionId: string = camera3) =>
  (await ctx.db.select().from(schema.cards).where(eq(schema.cards.positionId, positionId))).map((c) => c.tier).sort();

const totalXp = async () => (await ctx.db.select().from(schema.xpEvents)).reduce((sum, e) => sum + e.amount, 0);

describe("small rules", () => {
  it("works out a step's status from its date", () => {
    const signed = { signedAt: new Date("2025-06-15T12:00:00Z") };
    const at = (day: string) => stepStatus(signed, 12, new Date(`${day}T12:00:00Z`));
    expect(stepStatus(undefined, 12, new Date())).toBe("open");
    expect(stepStatus(signed, null, new Date("2030-01-01"))).toBe("done");
    expect(at("2026-05-01")).toBe("done");
    expect(at("2026-05-20")).toBe("expiring");
    expect(at("2026-06-15")).toBe("expired");
  });

  it("keeps month-end dates in the right month", () => {
    expect(addMonths(new Date("2026-01-31T00:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
  });

  it("changes rank every five levels, up to North Star", () => {
    expect([1, 4, 5, 9, 10, 15, 20, 40].map(rankFor)).toEqual([0, 0, 1, 1, 2, 3, 4, 4]);
  });

  it("levels up at 50, 150 and 300 XP", () => {
    expect([0, 49, 50, 150, 299, 300].map(levelFor)).toEqual([1, 1, 2, 3, 3, 4]);
  });

  it("lets a streak survive one week off, but not two in a row", () => {
    const weeks = ["2026-11-02", "2026-11-09", "2026-11-23", "2026-11-30", "2026-12-21"];
    expect(longestStreak(weeks)).toBe(4); // 11-16 was off; 12-07 and 12-14 ended it
    const run = weeks.slice(0, 4);
    expect(currentStreak(run, "2026-12-07")).toBe(4); // this week isn't over
    expect(currentStreak(run, "2026-12-14")).toBe(4); // one week off
    expect(currentStreak(run, "2026-12-21")).toBe(0); // two
    expect([streakAtRisk(run, "2026-12-07"), streakAtRisk(run, "2026-12-14")]).toEqual([false, true]);
  });

  it("gives a month its snowflake for one served and one sat in", () => {
    const week = (day: string, served: boolean, attended: boolean) => ({ week: day, served, attended });
    // The week of 30 November has its Sunday in December.
    expect(snowflakes([week("2026-11-09", true, false), week("2026-11-30", false, true)])).toEqual([]);
    expect(snowflakes([week("2026-11-09", true, false), week("2026-11-16", false, true)])).toEqual(["2026-11"]);
    expect(snowflakes([week("2026-11-09", true, true)])).toEqual(["2026-11"]);
    expect(snowflakes([week("2026-11-09", true, false), week("2026-11-16", true, false)])).toEqual([]);
  });
});

describe("signing off", () => {
  it("pays the category's XP into one sealed reward, once", async () => {
    const [a, b] = [await step("orientation"), await step()];
    const bronze = await path(camera3, 1, [a, b]);
    const { rewardId } = await sign(bronze, a);
    expect(await totalXp()).toBe(10);
    expect(await openedXp(ctx.db, volunteer)).toBe(0); // still sealed
    expect(await sign(bronze, a)).toEqual({});
    expect(await totalXp()).toBe(10);
    const [done] = await ctx.db.select().from(schema.completions);
    expect(done).toMatchObject({ signedBy: filmLead, signedTeamId: film });
    expect(rewardId).toBeDefined();
  });

  it("refuses your own steps, other steps, and paths you don't have", async () => {
    const [a, b] = [await step(), await step()];
    const bronze = await path(camera3, 1, [a]);
    const silver = await path(camera3, 2, [b]);
    await expect(signOff(ctx, { personId: volunteer, pathId: bronze, stepId: a, signerId: volunteer })).rejects.toThrow(RuleError);
    await expect(sign(bronze, b)).rejects.toThrow(RuleError);
    await expect(sign(silver, b)).rejects.toThrow(RuleError); // not assigned
    expect(await totalXp()).toBe(0);
  });

  it("seals the card, its bonus and the first awards until opened", async () => {
    const a = await step("milestone");
    const bronze = await path(camera3, 1, [a], { checkpoint: [a] });
    const { rewardId } = await sign(bronze, a);
    expect(await openedXp(ctx.db, volunteer)).toBe(0);

    const got = await openReward(ctx, volunteer, rewardId!);
    expect(got).toEqual({
      xp: 100, levelUp: 2, checkpoints: ["A milestone step"],
      cards: [{ positionId: camera3, tier: 1 }], awards: ["First Step", "First Card"], extra: null,
    });
    expect((await openReward(ctx, volunteer, rewardId!))?.levelUp).toBeNull();
    expect(await openReward(ctx, filmLead, rewardId!)).toBeUndefined(); // not theirs
  });

  it("pays a shared step once, counts it everywhere, and awards Two Teams", async () => {
    const [safety, a, b] = [await step("safety"), await step(), await step()];
    const camera = await path(camera3, 1, [safety, a]);
    const sound = await path(audio, 1, [safety, b]);
    await sign(camera, safety);
    expect(await sign(sound, safety)).toEqual({});
    await sign(camera, a);
    const last = await signOff(ctx, { personId: volunteer, pathId: sound, stepId: b, signerId: productionLead });
    expect(await tiers(camera3)).toEqual([1]);
    expect(await tiers(audio)).toEqual([1]);
    expect(await totalXp()).toBe(30 + 30 + 30 + 50 + 50);
    expect((await openReward(ctx, volunteer, last.rewardId!))?.awards).toContain("Two Teams");
  });

  it("reaches a checkpoint only when everything before it is done", async () => {
    const [a, b] = [await step(), await step()];
    const bronze = await path(camera3, 1, [a, b, await step()], { checkpoint: [b] });
    await sign(bronze, b);
    expect(await ctx.db.select().from(schema.checkpoints)).toHaveLength(0);
    await sign(bronze, a);
    expect(await ctx.db.select().from(schema.checkpoints)).toHaveLength(1);
  });
});

describe("card tiers", () => {
  it("waits for the lower tiers, then awards both", async () => {
    const [a, b] = [await step(), await step()];
    const bronze = await path(camera3, 1, [a]);
    const silver = await path(camera3, 2, [b]);
    await assign(silver);
    await sign(silver, b);
    expect(await tiers()).toEqual([]);
    await sign(bronze, a);
    expect(await tiers()).toEqual([1, 2]);
  });

  it("never awards an unassigned tier, but pays it out once assigned", async () => {
    const a = await step();
    const bronze = await path(camera3, 1, [a]);
    const silver = await path(camera3, 2, [a]);
    await sign(bronze, a);
    expect(await tiers()).toEqual([1]);
    await assign(silver);
    expect(await evaluate(ctx, volunteer)).toBeDefined();
    expect(await tiers()).toEqual([1, 2]);
    expect(await evaluate(ctx, volunteer)).toBeUndefined(); // nothing twice
  });

  it("is not blocked by a step added to, or expired in, a tier already earned", async () => {
    const [safety, b, extra] = [await step("safety", 12), await step(), await step()];
    const bronze = await path(camera3, 1, [safety]);
    await sign(bronze, safety, addMonths(new Date(), -13));
    expect(await tiers()).toEqual([1]); // earned at the time
    await addSteps(bronze, [extra], [], 5);
    const silver = await path(camera3, 2, [b]);
    await assign(silver);
    await sign(silver, b);
    expect(await tiers()).toEqual([1, 2]);
  });

  it("does not count an expired step toward a tier not yet earned", async () => {
    const [safety, a] = [await step("safety", 12), await step()];
    const bronze = await path(camera3, 1, [safety, a]);
    await sign(bronze, safety, addMonths(new Date(), -13));
    await sign(bronze, a);
    expect(await tiers()).toEqual([]);
  });

  it("awards nothing from a draft or an empty path", async () => {
    const a = await step();
    await path(camera3, 1, []);
    await path(audio, 1, [a], { draft: true });
    expect(await evaluate(ctx, volunteer)).toBeUndefined();
    expect(await tiers()).toEqual([]);
  });
});

describe("undo", () => {
  const back = (stepId: number, undoneBy: string = filmLead) => undo(ctx, { personId: volunteer, stepId, undoneBy });
  const count = async (table: typeof schema.rewards | typeof schema.cards | typeof schema.awards | typeof schema.checkpoints) =>
    (await ctx.db.select().from(table)).length;

  it("takes back everything that depended on the step, and only that", async () => {
    const [a, b, c] = [await step(), await step(), await step()];
    const bronze = await path(camera3, 1, [a, b], { checkpoint: [a, b] });
    const silver = await path(camera3, 2, [c]);
    await assign(silver);
    await sign(bronze, a);
    await sign(silver, c);
    await sign(bronze, b);
    expect(await tiers()).toEqual([1, 2]);

    await back(b);
    expect(await tiers()).toEqual([]); // Silver rested on Bronze
    expect(await count(schema.checkpoints)).toBe(1); // the one before the undone step stays
    expect(await totalXp()).toBe(60);
    expect((await ctx.db.select().from(schema.awards)).map((x) => x.kind)).toEqual(["first-step"]);

    await back(a);
    await back(c);
    expect(await totalXp()).toBe(0);
    expect(await count(schema.awards)).toBe(0);
    expect(await count(schema.rewards)).toBe(0); // the sealed rewards are gone too
  });

  it("keeps a card that was earned before the step joined its path", async () => {
    const [a, later] = [await step(), await step()];
    const bronze = await path(camera3, 1, [a]);
    await sign(bronze, a, new Date("2026-01-05T12:00:00Z"));
    await addSteps(bronze, [later], [], 1);
    await sign(bronze, later);
    await back(later);
    expect(await tiers()).toEqual([1]);
  });

  it("is only for the team that signed or the team that owns the step", async () => {
    const a = await step();
    const bronze = await path(camera3, 1, [a]);
    await sign(bronze, a);
    await expect(back(a, productionLead)).rejects.toThrow(RuleError);
    await expect(back(a, volunteer)).rejects.toThrow(RuleError);
    expect(await tiers()).toEqual([1]);
  });
});

describe("refreshers", () => {
  it("renews an expired step for 10 XP, once", async () => {
    const safety = await step("safety", 12);
    const bronze = await path(camera3, 1, [safety]);
    await sign(bronze, safety, addMonths(new Date(), -13));
    const before = await totalXp();
    expect((await sign(bronze, safety)).rewardId).toBeDefined();
    expect(await sign(bronze, safety)).toEqual({});
    expect(await totalXp()).toBe(before + 10);
    await undo(ctx, { personId: volunteer, stepId: safety, undoneBy: filmLead });
    expect(await totalXp()).toBe(0);
    expect(await tiers()).toEqual([]);
  });
});

describe("weekly check-in", () => {
  const on = (moment: string) => checkIn({ ...ctx, now: () => new Date(moment) }, volunteer);

  it("starts weeks on Monday, Edmonton time", () => {
    // Times that hold whether Edmonton is 6 or 7 hours behind UTC: tz data versions differ on winter.
    expect(weekOf(new Date("2026-12-14T05:00:00Z"))).toBe("2026-12-07"); // still Sunday night there
    expect(weekOf(new Date("2026-12-14T08:00:00Z"))).toBe("2026-12-14");
  });

  it("counts once a week and builds a streak", async () => {
    expect((await on("2026-12-07T18:00:00Z")).rewardId).toBeDefined();
    expect(await on("2026-12-09T18:00:00Z")).toEqual({});
    expect(await totalXp()).toBe(5);
    for (const day of ["14", "21", "28"]) await on(`2026-12-${day}T18:00:00Z`);
    expect((await ctx.db.select().from(schema.awards)).map((x) => x.kind)).toEqual(["four-week-streak"]);
    expect(currentStreak(["2026-12-07", "2026-12-14"], "2026-12-21")).toBe(2); // this week is still open
    expect(currentStreak(["2026-12-07"], "2026-12-28")).toBe(0);
  });

  it("counts sitting in a service the same as serving, even in the same week", async () => {
    const sit = (moment: string) => checkIn({ ...ctx, now: () => new Date(moment) }, volunteer, "attended");
    expect(await on("2026-12-08T18:00:00Z")).toMatchObject({ snowflake: false });
    expect(await sit("2026-12-09T18:00:00Z")).toMatchObject({ snowflake: true });
    expect(await sit("2026-12-10T18:00:00Z")).toEqual({});
    expect(await totalXp()).toBe(10);
    expect(await ctx.db.select().from(schema.checkins)).toMatchObject([{ served: true, attended: true }]);
  });

  it("keeps building a streak from services alone", async () => {
    for (const day of ["07", "21"]) {
      await checkIn({ ...ctx, now: () => new Date(`2026-12-${day}T18:00:00Z`) }, volunteer, "attended");
    }
    const weeks = (await ctx.db.select().from(schema.checkins)).map((c) => c.week);
    expect(currentStreak(weeks, "2026-12-21")).toBe(2);
  });
});
