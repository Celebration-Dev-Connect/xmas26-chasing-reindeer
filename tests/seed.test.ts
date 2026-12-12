import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_POSITIONS } from "../src/demo.ts";
import type { Directory } from "../src/directory.ts";
import { openedXp, openReward, signOff } from "../src/rewards.ts";
import * as schema from "../src/schema.ts";
import { seedIfEmpty } from "../src/seed.ts";
import { fakeDirectory } from "./fake-directory.ts";

const { volunteer, lapsed, filmLead } = DEMO_PEOPLE;
const { camera3, audio } = DEMO_POSITIONS;

let opened: Awaited<ReturnType<typeof openDb>>;
const directory = fakeDirectory();

beforeAll(async () => {
  opened = await openDb(undefined, "memory://");
});
afterAll(() => opened.close());

const cardsOf = (personId: string) => opened.db.select().from(schema.cards).where(eq(schema.cards.personId, personId));
const sealed = (personId: string) =>
  opened.db.select().from(schema.rewards).where(and(eq(schema.rewards.personId, personId), isNull(schema.rewards.openedAt)));

describe("sample data", () => {
  it("leaves nothing behind when loading fails, so it can be retried", async () => {
    const broken: Directory = { ...directory, positionsOf: async () => { throw new Error("Planning Center is down"); } };
    await expect(seedIfEmpty({ db: opened.db, directory: broken })).rejects.toThrow("down");
    expect(await opened.db.select().from(schema.paths)).toHaveLength(0);
  });

  it("loads once", async () => {
    expect(await seedIfEmpty({ db: opened.db, directory })).toBe(true);
    expect(await seedIfEmpty({ db: opened.db, directory })).toBe(false);
  });

  it("gives the lapsed volunteer an opened Bronze card despite the expired safety step", async () => {
    expect((await cardsOf(lapsed)).map((c) => [c.positionId, c.tier])).toEqual([[camera3, 1]]);
    expect(await sealed(lapsed)).toHaveLength(0);
  });

  it("leaves the demo volunteer one sealed Audio card and no Camera 3 card", async () => {
    expect((await cardsOf(volunteer)).map((c) => c.positionId)).toEqual([audio]);
    const waiting = await sealed(volunteer);
    expect(waiting).toHaveLength(1);
    const before = await openedXp(opened.db, volunteer);
    expect(before).toBeGreaterThan(0);
    const got = await openReward({ db: opened.db, directory }, volunteer, waiting[0]!.id);
    expect(got?.cards).toEqual([{ positionId: audio, tier: 1 }]);
    expect(got?.awards).toContain("First Card");
    expect(got?.extra).toEqual({ kind: "sticker", name: "Golden headset" });
  });

  it("is one sign-off away from the Camera 3 Bronze card", async () => {
    const [bronze] = await opened.db.select().from(schema.paths)
      .where(and(eq(schema.paths.positionId, camera3), eq(schema.paths.tier, 1)));
    const steps = await opened.db.select().from(schema.pathSteps).where(eq(schema.pathSteps.pathId, bronze!.id));
    const done = new Set((await opened.db.select().from(schema.completions)
      .where(eq(schema.completions.personId, volunteer))).map((c) => c.stepId));
    const open = steps.filter((s) => !done.has(s.stepId));
    expect(open).toHaveLength(1);

    const ctx = { db: opened.db, directory, drawExtra: () => null };
    const { rewardId } = await signOff(ctx, { personId: volunteer, pathId: bronze!.id, stepId: open[0]!.stepId, signerId: filmLead });
    const got = await openReward(ctx, volunteer, rewardId!);
    expect(got?.cards).toEqual([{ positionId: camera3, tier: 1 }]);
    expect(got?.awards).toEqual(["Two Teams"]);
  });
});
