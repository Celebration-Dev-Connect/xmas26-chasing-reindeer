// Sample paths and progress for the demo. Loaded once, into empty tables.

import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "./demo.ts";
import type { Db } from "./db.ts";
import type { Directory } from "./directory.ts";
import { addMonths, openReward, signOff } from "./rewards.ts";
import { paths, pathSteps, steps, type Category, type Extra } from "./schema.ts";

type NewStep = { title: string; category: Category; instructions: string; owner?: string; validMonths?: number };
/** A step id, and whether it is a checkpoint in this path. */
type Item = [stepId: number, checkpoint?: "checkpoint"];

const DAY = 24 * 60 * 60 * 1000;

async function addStep(db: Db, teamId: string, step: NewStep): Promise<number> {
  const { owner, ...values } = step;
  const [row] = await db.insert(steps).values({ ...values, ownerTeamId: owner ?? teamId }).returning();
  return row!.id;
}

async function addPath(db: Db, teamId: string, positionId: string, tier: number, list: (NewStep | number | [NewStep | number, "checkpoint"])[]) {
  const [path] = await db.insert(paths).values({ teamId, positionId, tier, publishedAt: new Date() }).returning();
  const items: Item[] = [];
  for (const entry of list) {
    const [step, mark] = Array.isArray(entry) ? entry : [entry, undefined];
    const stepId = typeof step === "number" ? step : await addStep(db, teamId, step);
    await db.insert(pathSteps).values({ pathId: path!.id, stepId, position: items.length, checkpoint: mark === "checkpoint" });
    items.push([stepId, mark]);
  }
  return { id: path!.id, stepIds: items.map(([stepId]) => stepId) };
}

const s = (title: string, category: Category, instructions: string): NewStep => ({ title, category, instructions });

async function createPaths(db: Db) {
  const { film, production, kids, security } = DEMO_TEAMS;
  const { camera3, audio, kidsClassLeader } = DEMO_POSITIONS;

  // Church-wide, so one team owns it and every path shares it.
  const safety = await addStep(db, security, {
    title: "Yearly safety", category: "safety", validMonths: 12,
    instructions: "Find the exits, the first aid kit and the fire meeting point. Know who to call.",
  });

  const cameraBronze = await addPath(db, film, camera3, 1, [
    s("Meet the Film team", "orientation", "Say hello and find out where the gear lives."),
    [safety, "checkpoint"],
    s("Power up and check your headset", "skill", "Turn on Camera 3, set white balance and check you can hear the director."),
    [s("Shadow a service beside Camera 3", "shadowing", "Stand with an operator for a whole service and watch their moves."), "checkpoint"],
    [s("Run Camera 3 for a full service", "milestone", "You are on the camera. A lead watches and cheers."), "checkpoint"],
  ]);
  await addPath(db, film, camera3, 2, [
    s("Smooth pans and tilts", "skill", "Follow a walking speaker without a bump."),
    [s("Keep a moving speaker in focus", "skill", "Pull focus while they move towards you and away."), "checkpoint"],
    s("Take director cues", "skill", "Frame the shot the director asks for before they ask twice."),
    [s("Run a service without help", "milestone", "A full service with nobody standing beside you."), "checkpoint"],
  ]);
  await addPath(db, film, camera3, 3, [
    s("Frame worship moments", "skill", "Find the hands, the faces and the instruments that tell the story."),
    [s("Set up and pack down Camera 3", "skill", "From the case to live, and back again."), "checkpoint"],
    [s("Coach a new volunteer at rehearsal", "milestone", "Show someone the ropes, kindly."), "checkpoint"],
  ]);
  await addPath(db, film, camera3, 4, [
    s("Cover any camera position", "skill", "Run Camera 1 or 2 when someone is away."),
    [s("Fix a lost video signal", "skill", "Trace the cable, swap it, stay calm."), "checkpoint"],
    [s("Lead the camera huddle", "milestone", "Brief the team before a service and pray with them."), "checkpoint"],
  ]);
  await addPath(db, film, camera3, 5, [
    s("Train a new operator to Bronze", "milestone", "Walk one person from hello to their first service."),
    [s("Direct a full rehearsal", "milestone", "Sit in the director's chair and call the shots."), "checkpoint"],
    [s("Improve the camera guide", "milestone", "Write down what you wish you had known."), "checkpoint"],
  ]);

  const audioBronze = await addPath(db, production, audio, 1, [
    s("Meet the Production team", "orientation", "Say hello and tour the sound desk."),
    [safety, "checkpoint"],
    s("Swap batteries and hand out mics", "skill", "Fresh batteries in, right mic to the right person."),
    [s("Shadow a service at the sound desk", "shadowing", "Watch the levels and ask why they move."), "checkpoint"],
    [s("Run the soundcheck", "milestone", "Get the band and the speaker sounding great."), "checkpoint"],
  ]);

  await addPath(db, kids, kidsClassLeader, 1, [
    s("Meet the Celebration Kids team", "orientation", "Say hello and find your room."),
    [safety, "checkpoint"],
    [s("Check-in and pick-up rules", "safety", "Who can collect a child, and how you check."), "checkpoint"],
    s("Shadow a Sunday class", "shadowing", "Watch how the leader keeps it fun and calm."),
    [s("Lead the lesson activity", "milestone", "Run the craft or game yourself."), "checkpoint"],
  ]);

  return { cameraBronze, audioBronze };
}

/** Returns false if there was already data. All in one transaction, so a failed run can be retried. */
export async function seedIfEmpty({ db, directory }: { db: Db; directory: Directory }, today = new Date()): Promise<boolean> {
  if ((await db.select().from(paths).limit(1)).length) return false;

  await db.transaction(async (tx) => {
    const inTx = tx as unknown as Db;
    const { cameraBronze, audioBronze } = await createPaths(inTx);
    const { volunteer, lapsed, filmLead, productionLead } = DEMO_PEOPLE;

    // The first surprise is a frame to try on, and the one left sealed holds a sticker.
    let surprise: Extra | null = null;
    const ctx = {
      db: inTx,
      directory,
      drawExtra: () => {
        const next = surprise;
        surprise = null;
        return next;
      },
    };
    const sign = async (personId: string, pathId: number, stepId: number, signerId: string, signedAt: Date) =>
      (await signOff(ctx, { personId, pathId, stepId, signerId, signedAt })).rewardId;
    const open = async (personId: string, rewardId: number | undefined) => {
      if (rewardId !== undefined) await openReward(ctx, personId, rewardId);
    };
    const daysAgo = (days: number) => new Date(today.getTime() - days * DAY);

    // Finished Camera 3 Bronze 13 months ago, so their yearly safety has run out.
    for (const stepId of cameraBronze.stepIds) {
      await open(lapsed, await sign(lapsed, cameraBronze.id, stepId, filmLead, addMonths(today, -13)));
    }

    // One step short of Camera 3 Bronze…
    surprise = { kind: "frame", name: "Starlight" };
    for (const [i, stepId] of cameraBronze.stepIds.slice(0, -1).entries()) {
      await open(volunteer, await sign(volunteer, cameraBronze.id, stepId, filmLead, daysAgo(30 - i * 7)));
    }
    // …and has just finished Audio Bronze, with that reward still waiting.
    const [meet, , ...rest] = audioBronze.stepIds; // the second step is safety, already done
    const remaining = [meet!, ...rest];
    for (const [i, stepId] of remaining.entries()) {
      const last = i === remaining.length - 1;
      if (last) surprise = { kind: "sticker", name: "Golden headset" };
      const rewardId = await sign(volunteer, audioBronze.id, stepId, productionLead, daysAgo(remaining.length - i));
      if (!last) await open(volunteer, rewardId);
    }
  });
  return true;
}
