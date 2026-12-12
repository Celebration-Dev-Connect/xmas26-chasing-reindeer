// Sample paths and progress for the demo. Each part is loaded once per database and recorded, so it
// never comes back to overwrite what people have done since. To add more samples later, add another
// runOnce step at the bottom with a new id.

import { and, asc, eq, isNull, notInArray } from "drizzle-orm";
import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "./demo.ts";
import { runOnce, type Db } from "./db.ts";
import type { Directory } from "./directory.ts";
import {
  addMonths, CATEGORY_XP, checkIn, evaluate, FRAMES, NOTES, openReward, signOff, STICKERS, type RewardsContext,
} from "./rewards.ts";
import {
  checkins,
  teamPaths,
  assignments, cards, cardSettings, completions, paths, pathSteps, rewards, steps, xpEvents, type Category, type Extra,
} from "./schema.ts";
import { monthOf, weekOf } from "./rhythm.ts";
import { teamPathId } from "./team-paths.ts";

type NewStep = { title: string; category: Category; instructions: string; owner?: string; validMonths?: number };
/** A new step or the id of a shared one, optionally marked as a checkpoint. */
type Item = NewStep | number | [NewStep | number, "checkpoint"];
type SeededPath = { id: number; tier: number; teamId: string; steps: { id: number; category: Category }[] };
/** Each position's paths, Bronze first. */
type Paths = Map<string, SeededPath[]>;

const DAY = 24 * 60 * 60 * 1000;

const s = (title: string, category: Category, instructions: string): NewStep => ({ title, category, instructions });
const skill = (title: string, how: string) => s(title, "skill", how);
const milestone = (title: string, how: string) => s(title, "milestone", how);
const cp = (step: NewStep | number): Item => [step, "checkpoint"];

async function addStep(db: Db, teamId: string, step: NewStep): Promise<number> {
  const { owner, ...values } = step;
  const [row] = await db.insert(steps).values({ ...values, ownerTeamId: owner ?? teamId }).returning();
  return row!.id;
}

/** Published paths for one position, one per tier given. */
async function addPaths(db: Db, all: Paths, teamId: string, positionId: string, tiers: Item[][]) {
  const made: SeededPath[] = [];
  for (const [index, list] of tiers.entries()) {
    const [path] = await db.insert(paths)
      .values({ teamId, positionId, tier: index + 1, publishedAt: new Date() })
      .returning();
    const added: SeededPath["steps"] = [];
    for (const item of list) {
      const [step, mark] = Array.isArray(item) ? item : [item, undefined];
      const id = typeof step === "number" ? step : await addStep(db, teamId, step);
      const [{ category } = { category: "skill" as Category }] =
        await db.select({ category: steps.category }).from(steps).where(eq(steps.id, id));
      await db.insert(pathSteps)
        .values({ pathId: path!.id, stepId: id, position: added.length, checkpoint: mark === "checkpoint" });
      added.push({ id, category });
    }
    made.push({ id: path!.id, tier: index + 1, teamId, steps: added });
  }
  all.set(positionId, made);
}

async function createPaths(db: Db): Promise<Paths> {
  const { production, kids, security } = DEMO_TEAMS;
  const at = DEMO_POSITIONS;
  const all: Paths = new Map();
  const shared = (step: NewStep) => addStep(db, production, step);

  // Church-wide, so one team owns it and every Bronze path shares it.
  const safety = await addStep(db, security, {
    title: "Yearly safety", category: "safety", validMonths: 12,
    instructions: "Find the exits, the first aid kit and the fire meeting point. Know who to call.",
  });
  const meet = await shared(s("Meet the Production team", "orientation", "Say hello and tour the booth."));

  // Video Director
  await addPaths(db, all, production, at.videoDirector, [
    [meet, cp(safety),
      skill("Learn the switcher and talkback", "Cut between cameras and talk to the crew without tripping over it."),
      cp(s("Shadow the director for a service", "shadowing", "Sit beside the director and follow every call.")),
      cp(milestone("Call a full service", "You are directing. A lead sits beside you."))],
    [skill("Call camera cues calmly", "Ready, then take. Give operators time to get there."),
      cp(skill("Cut in time with the music", "Change shots on the phrase, not in the middle of it.")),
      cp(milestone("Direct a service without help", "A whole service with nobody beside you."))],
    [skill("Plan shots from the run sheet", "Know what each camera does before the service starts."),
      cp(skill("Run the pre-service camera check", "Every camera framed, focused and matched.")),
      cp(milestone("Coach a new director", "Talk someone through their first rehearsal."))],
    [skill("Recover when a camera drops out", "Cover the gap so nobody at home notices."),
      cp(skill("Direct a special service", "Baptisms, guests and everything that moves.")),
      cp(milestone("Lead the video huddle", "Brief the crew and pray with them."))],
    [milestone("Train a new director to Bronze", "Walk one person from hello to their first call."),
      cp(milestone("Direct the Christmas production", "The big one.")),
      cp(milestone("Write the directing guide", "Write down what you wish you had known."))],
  ]);

  // Cameras share the basics; each has its own shot.
  const power = await shared(skill("Power up, white balance and headset", "Camera on, colours right, director in your ear."));
  const cues = await shared(skill("Take director cues", "Have the shot ready before they ask twice."));
  const pack = await shared(skill("Set up and pack down a camera", "From the case to live, and back again."));
  const signal = await shared(skill("Trace a lost video signal", "Check the cable, swap it, stay calm."));
  const huddle = await shared(milestone("Lead the camera huddle", "Brief the camera crew before a service."));
  const rehearsal = await shared(milestone("Direct a full rehearsal", "Sit in the director's chair and call the shots."));
  const cameras = [
    [at.camera1, "the wide shot from front of house"],
    [at.camera2, "the close-up on the speaker"],
    [at.camera3, "the roaming handheld"],
    [at.camera4, "the stage-left shot"],
    [at.camera5, "the overhead jib"],
    [at.camera6, "the crowd and baptism shots"],
  ] as const;
  for (const [index, [positionId, shot]] of cameras.entries()) {
    const name = `Camera ${index + 1}`;
    await addPaths(db, all, production, positionId, [
      [meet, cp(safety), power,
        cp(s(`Shadow a service beside ${name}`, "shadowing", `Watch how the operator handles ${shot}.`)),
        cp(milestone(`Run ${name} for a full service`, "You are on the camera. A lead watches and cheers."))],
      [cues, cp(skill(`${name}: nail ${shot}`, "Smooth, level and in focus, every time.")),
        cp(milestone(`Run ${name} without help`, "A full service with nobody standing beside you."))],
      [pack, cp(skill(`${name}: tell the story with ${shot}`, "Find the hands and faces that matter.")),
        cp(milestone(`Coach someone new on ${name}`, "Show someone the ropes, kindly."))],
      [signal, cp(skill(`${name}: cover a special service`, `Keep ${shot} steady when the plan changes.`)), cp(huddle)],
      [milestone(`Train a new ${name} operator to Bronze`, "Walk one person from hello to their first service."),
        cp(milestone(`Write the ${name} shot guide`, `Write down how to get ${shot} right.`)),
        cp(rehearsal)],
    ]);
  }

  // Graphics share the software; each looks after its own content.
  const load = await shared(skill("Open the slide software and load a service", "Find this week's service and check it."));
  const typo = await shared(skill("Fix a typo live without anyone noticing", "Edit off screen, then bring it back."));
  const prepare = await shared(skill("Prepare a service ahead of Sunday", "Everything built and checked by Friday."));
  const freeze = await shared(skill("Recover when the screen freezes", "Switch to the backup and keep going."));
  const gfxHuddle = await shared(milestone("Lead the graphics huddle", "Walk the team through the run sheet."));
  const graphics = [
    [at.graphics1, "song lyrics"],
    [at.graphics2, "scripture and sermon slides"],
    [at.graphics3, "lower thirds and announcements"],
  ] as const;
  for (const [index, [positionId, content]] of graphics.entries()) {
    const name = `Graphics ${index + 1}`;
    await addPaths(db, all, production, positionId, [
      [meet, cp(safety), load,
        cp(s(`Shadow ${name} for a service`, "shadowing", `Watch how ${content} are run.`)),
        cp(milestone(`Run ${name} for a full service`, "You are on the keys. A lead sits beside you."))],
      [typo, cp(skill(`${name}: stay ahead of the room`, `Have ${content} up before anyone looks for them.`)),
        cp(milestone(`Run ${name} without help`, "A full service on your own."))],
      [prepare, cp(skill(`${name}: design a new look`, `Make ${content} clear from the back row.`)),
        cp(milestone(`Coach someone new on ${name}`, "Show someone the ropes, kindly."))],
      [freeze, cp(skill(`${name}: handle a last-minute change`, `Rework ${content} with minutes to go.`)), cp(gfxHuddle)],
      [milestone(`Train a new ${name} operator to Bronze`, "Walk one person from hello to their first service."),
        cp(milestone(`Write the ${name} guide`, "Write down what you wish you had known.")),
        cp(milestone(`${name}: run a Christmas production`, `All the ${content}, on the night.`))],
    ]);
  }

  await addPaths(db, all, kids, at.kidsClassLeader, [
    [s("Meet the Celebration Kids team", "orientation", "Say hello and find your room."),
      cp(safety),
      cp(s("Check-in and pick-up rules", "safety", "Who can collect a child, and how you check.")),
      s("Shadow a Sunday class", "shadowing", "Watch how the leader keeps it fun and calm."),
      cp(milestone("Lead the lesson activity", "Run the craft or game yourself."))],
  ]);

  await addOtherTeams(db, all, safety);
  return all;
}

/** Cafe and Ushers, so someone can be seen climbing on several teams at once. */
async function addOtherTeams(db: Db, all: Paths, safety: number) {
  const { ushers, cafe } = DEMO_TEAMS;
  const at = DEMO_POSITIONS;
  await addPaths(db, all, ushers, at.usher, [
    [s("Meet the Ushers", "orientation", "Say hello and learn the room."),
      cp(safety),
      skill("Welcome people and find them a seat", "Smile first, then point the way."),
      cp(s("Shadow an usher for a service", "shadowing", "Watch how they read the room.")),
      cp(milestone("Look after a door for a whole service", "Your door, your people."))],
    [skill("Seat latecomers without a fuss", "Quietly, kindly, near the aisle."),
      cp(skill("Run the offering", "Everyone covered, nobody rushed.")),
      cp(milestone("Look after a section on your own", "A whole section, start to finish."))],
    [skill("Stay calm in a medical moment", "Get help, make space, keep people moving."),
      cp(skill("Look after a first-time family", "Walk them to Kids and back to their seats.")),
      cp(milestone("Coach a new usher", "Show them how you do it."))],
  ]);
  await addPaths(db, all, cafe, at.cashier, [
    [s("Meet the Cafe team", "orientation", "Say hello and find the aprons."),
      cp(safety),
      skill("Open the till", "Float counted, card reader on."),
      cp(s("Shadow a shift on the till", "shadowing", "Watch how the queue keeps moving.")),
      cp(milestone("Run the till on a Sunday", "Your shift. A lead is close by."))],
    [skill("Keep a rush friendly", "Short queue, warm hello."),
      cp(skill("Balance the till at close", "Count it, note it, lock it.")),
      cp(milestone("Open the cafe on your own", "First in, coffee on."))],
  ]);
}

type Progress = {
  personId: string;
  /** For each position: how many tiers are finished, and how many steps into the next one. */
  positions: [positionId: string, tiers: number, extraSteps?: number][];
  /** Days ago the first step was signed. Over 335 and yearly safety is about to expire. */
  since?: number;
  /** Weeks in a row checked in, up to last week. */
  streak?: number;
  /** A collected frame to put on one card. */
  frame?: [positionId: string, name: string];
};

const P = DEMO_POSITIONS;
const ROSTER: Progress[] = [
  // Veterans with several Diamond cards; the first holds the whole Diamond Camera Team set
  { personId: DEMO_PEOPLE.veteran, streak: 6, frame: [P.camera1, "Holly"],
    positions: [[P.videoDirector, 5], [P.camera1, 5], [P.camera2, 5], [P.camera3, 5], [P.camera4, 5], [P.camera5, 5], [P.camera6, 5]] },
  { personId: "1177", streak: 5, frame: [P.graphics1, "Starlight"],
    positions: [[P.graphics1, 5], [P.graphics2, 5], [P.graphics3, 3, 1]] },
  { personId: "1132", streak: 4, frame: [P.camera3, "Snowfall"],
    positions: [[P.camera3, 5], [P.camera4, 5], [P.camera5, 4, 1]] },
  // In between
  { personId: DEMO_PEOPLE.midway, streak: 3, positions: [[P.camera2, 3, 2], [P.camera6, 2]] },
  { personId: "1101", streak: 2, positions: [[P.graphics1, 4, 1], [P.videoDirector, 2]] },
  { personId: "1016", positions: [[P.camera1, 2], [P.camera4, 1, 2]] },
  { personId: "1058", positions: [[P.graphics2, 3, 1], [P.graphics3, 1]] },
  // Climbing on four teams at once: Production, Celebration Kids, Ushers and Cafe
  { personId: DEMO_PEOPLE.multiTeam, streak: 4,
    positions: [[P.camera5, 2, 1], [P.graphics3, 1], [P.kidsClassLeader, 1], [P.usher, 3], [P.cashier, 1, 1]] },
  { personId: "1020", since: 345, positions: [[P.camera4, 3], [P.camera6, 1]] },
  // Just starting (Camera 6 newcomer 1090 has nothing yet)
  { personId: "1009", positions: [[P.camera5, 0, 3]] },
  { personId: "1105", positions: [[P.graphics3, 0, 1]] },
];

const EXTRAS: Extra[] = [
  { kind: "frame", name: "Starlight" },
  { kind: "sticker", name: "Coffee hero" },
  { kind: "note", name: "Sunday is better with you on the team." },
  { kind: "frame", name: "Holly" },
  { kind: "sticker", name: "Candy cane" },
  { kind: "frame", name: "Snowfall" },
];

/**
 * Months of history for one person, loaded in bulk. Step XP is written directly; checkpoints, cards,
 * bonuses and awards come from the same rules a real sign-off uses. Everything is left opened.
 */
async function loadHistory(ctx: RewardsContext, all: Paths, person: Progress, today: Date) {
  const { db } = ctx;
  const { personId } = person;
  const teams = await ctx.directory.teams();
  const leadOf = (teamId: string) => teams.find((t) => t.id === teamId)?.leaderIds[0] ?? DEMO_PEOPLE.productionLead;
  // A reward already waiting for them stays sealed.
  const waiting = (await db.select().from(rewards)
    .where(and(eq(rewards.personId, personId), isNull(rewards.openedAt)))).map((r) => r.id);

  const already = new Set(
    (await db.select().from(completions).where(eq(completions.personId, personId))).map((c) => c.stepId),
  );
  const done = new Map<number, { category: Category; teamId: string }>();
  for (const [positionId, tiers, extraSteps = 0] of person.positions) {
    const list = all.get(positionId)!;
    for (const path of list) {
      if (path.tier > 1 && (path.tier <= tiers || (path.tier === tiers + 1 && extraSteps))) {
        await db.insert(assignments).values({ personId, pathId: path.id, assignedBy: leadOf(path.teamId) }).onConflictDoNothing();
      }
      const count = path.tier <= tiers ? path.steps.length : path.tier === tiers + 1 ? extraSteps : 0;
      for (const step of path.steps.slice(0, count)) {
        if (!already.has(step.id)) done.set(step.id, { category: step.category, teamId: path.teamId });
      }
    }
  }

  for (let week = person.streak ?? 0; week >= 1; week--) {
    await checkIn({ ...ctx, now: () => new Date(today.getTime() - week * 7 * DAY) }, personId);
  }

  if (done.size) {
    const since = person.since ?? 300;
    const [reward] = await db.insert(rewards).values({ personId }).returning();
    await db.insert(completions).values([...done].map(([stepId, { teamId }], i) => ({
      personId, stepId, signedBy: leadOf(teamId), signedTeamId: teamId,
      // The first two steps (meet the team, yearly safety) share the first day.
      signedAt: new Date(today.getTime() - (since - Math.floor((Math.max(0, i - 1) * (since - 12)) / done.size)) * DAY),
    })));
    await db.insert(xpEvents).values([...done].map(([stepId, { category }]) => ({
      personId, amount: CATEGORY_XP[category], sourceKey: `step:${personId}:${stepId}`, rewardId: reward!.id,
    })));
    await evaluate(ctx, personId);
  }
  await db.update(rewards).set({ openedAt: today }).where(and(
    eq(rewards.personId, personId), isNull(rewards.openedAt),
    waiting.length ? notInArray(rewards.id, waiting) : undefined,
  ));

  if (person.frame) {
    const [positionId, frame] = person.frame;
    await db.insert(cardSettings).values({ personId, positionId, frame });
  }
}

/** The published paths these positions already have, with their steps. */
async function pathsFor(db: Db, positionIds: string[]): Promise<Paths> {
  const all: Paths = new Map();
  for (const positionId of positionIds) {
    const found = await db.select().from(paths)
      .where(and(eq(paths.positionId, positionId), eq(paths.archived, false))).orderBy(asc(paths.tier));
    const list: SeededPath[] = [];
    for (const path of found.filter((p) => p.publishedAt)) {
      const added = await db.select({ id: steps.id, category: steps.category }).from(pathSteps)
        .innerJoin(steps, eq(steps.id, pathSteps.stepId))
        .where(eq(pathSteps.pathId, path.id)).orderBy(asc(pathSteps.position));
      list.push({ id: path.id, tier: path.tier, teamId: path.teamId, steps: added });
    }
    all.set(positionId, list);
  }
  return all;
}

/**
 * For a database loaded before grouped sets existed: gives the veteran the rest of the cameras
 * without resetting anyone's progress. Does nothing once they have them.
 */
async function completeCameraSet(ctx: RewardsContext, today: Date) {
  const { db } = ctx;
  const personId = DEMO_PEOPLE.veteran;
  const rest = [P.camera3, P.camera4, P.camera5, P.camera6];
  const [has] = await db.select().from(cards)
    .where(and(eq(cards.personId, personId), eq(cards.positionId, P.camera3), eq(cards.tier, 5)));
  if (has) return;

  const all = await pathsFor(db, rest);
  await loadHistory(ctx, all, { personId, positions: rest.map((id) => [id, 5]) }, today);
}

/** The same kind of top-up for the Cafe and Ushers paths, and the person climbing on four teams. */
async function addMultiTeamExample(ctx: RewardsContext, today: Date) {
  const { db } = ctx;
  const [has] = await db.select().from(paths).where(eq(paths.positionId, P.usher)).limit(1);
  const [safety] = await db.select().from(steps).where(eq(steps.title, "Yearly safety")).limit(1);
  if (has || !safety) return;

  const all: Paths = new Map();
  await addOtherTeams(db, all, safety.id);
  const positions: Progress["positions"] = [[P.usher, 3], [P.cashier, 1, 1]];
  await loadHistory(ctx, all, { personId: DEMO_PEOPLE.multiTeam, positions }, today);
}

/**
 * A few sample people also sat in a service in earlier months, so there are snowflakes to see. This
 * month is left for them to complete.
 */
async function addSatInWeeks(db: Db, today: Date) {
  for (const personId of [DEMO_PEOPLE.veteran, DEMO_PEOPLE.multiTeam, DEMO_PEOPLE.midway]) {
    await sitInEarlierMonths(db, personId, today);
  }
}

/** Marks one week of each earlier month they checked in as also sat in a service. */
async function sitInEarlierMonths(db: Db, personId: string, today: Date) {
  const thisMonth = monthOf(weekOf(today));
  const mine = await db.select().from(checkins).where(eq(checkins.personId, personId)).orderBy(asc(checkins.week));
  const done = new Set<string>();
  for (const { week } of mine) {
    const month = monthOf(week);
    if (month >= thisMonth || done.has(month)) continue;
    done.add(month);
    await db.update(checkins).set({ attended: true })
      .where(and(eq(checkins.personId, personId), eq(checkins.week, week)));
  }
}

/** Paths for the showcase's other teams, for any of these positions that has none of its own yet. */
async function addShowcasePaths(db: Db, safety: number) {
  const { worship, greeting, hospitality } = DEMO_TEAMS;
  const at = DEMO_POSITIONS;
  const plans: [teamId: string, positionId: string, tiers: Item[][]][] = [
    [worship, at.vocals, [
      [s("Meet the Worship team", "orientation", "Say hello and find the green room."), cp(safety),
        skill("Hold your mic like a pro", "Close, steady, and never pointed at a speaker."),
        cp(milestone("Sing your first Sunday", "You're on the platform."))],
      [skill("Learn the set by Thursday", "Words and melody, no surprises."),
        cp(milestone("Sing a month without a lyric sheet", "Eyes up, on the room."))],
      [skill("Find a harmony and hold it", "Support the lead, don't race them."),
        cp(milestone("Lead one song", "Bring the room in."))],
      [skill("Follow the leader's cues", "Ready for the extra chorus."),
        cp(milestone("Lead a whole set", "Start to finish."))],
      [skill("Teach a new vocalist", "Warm up together and listen."),
        cp(milestone("Lead worship at Christmas", "The big one."))],
    ]],
    [hospitality, at.host, [
      [s("Meet the Hospitality team", "orientation", "Find the kettle and the spare chairs."), cp(safety),
        cp(milestone("Host a Sunday", "Everyone gets a hello."))],
      [skill("Spot someone on their own", "Go over, learn their name."),
        cp(milestone("Introduce a newcomer to a group", "Don't leave until they're talking."))],
      [skill("Plan a welcome lunch", "Numbers, food, and someone to pray."),
        cp(milestone("Host a welcome lunch", "Your table, your guests."))],
    ]],
    [greeting, at.welcomeDesk, [
      [s("Meet the Greeting team", "orientation", "Learn where everything is."), cp(safety),
        cp(milestone("Run the desk for a service", "Answers, directions and a smile."))],
      [skill("Sign a family in to Kids", "Quick, friendly and accurate."),
        cp(milestone("Train someone on the desk", "Show them how you do it."))],
    ]],
  ];
  for (const [teamId, positionId, tiers] of plans) {
    const [has] = await db.select().from(paths)
      .where(and(eq(paths.positionId, positionId), eq(paths.archived, false))).limit(1);
    if (!has) await addPaths(db, new Map(), teamId, positionId, tiers);
  }
}

/** One person with a card of every rank, the whole of Production at Diamond, and a full shelf of extras. */
async function addShowcase(ctx: RewardsContext, today: Date) {
  const { db } = ctx;
  const personId = DEMO_PEOPLE.showcase;
  const [safety] = await db.select().from(steps).where(eq(steps.title, "Yearly safety")).limit(1);
  if (!safety) return;
  await addShowcasePaths(db, safety.id);

  const production = [P.videoDirector, P.camera1, P.camera2, P.camera3, P.camera4, P.camera5, P.camera6,
    P.graphics1, P.graphics2, P.graphics3];
  const positions: Progress["positions"] = [
    ...production.map((id): Progress["positions"][number] => [id, 5]),
    [P.vocals, 4, 1], // Emerald, on the way to Diamond
    [P.usher, 3], // Gold
    [P.host, 2, 1], // Silver
    [P.welcomeDesk, 1, 1], // Bronze
  ];

  // One surprise per weekly check-in until they have one of everything.
  const surprises: Extra[] = [
    ...FRAMES.map((name): Extra => ({ kind: "frame", name })),
    ...STICKERS.map((name): Extra => ({ kind: "sticker", name })),
    ...NOTES.map((name): Extra => ({ kind: "note", name })),
  ];
  const all = await pathsFor(db, positions.map(([id]) => id));
  await loadHistory({ ...ctx, drawExtra: () => surprises.shift() ?? null }, all,
    { personId, positions, streak: 12 }, today);
  await sitInEarlierMonths(db, personId, today);
  await db.insert(cardSettings).values([
    { personId, positionId: P.videoDirector, frame: "Holly" },
    { personId, positionId: P.camera1, frame: "Starlight" },
    { personId, positionId: P.graphics1, frame: "Snowfall" },
  ]).onConflictDoNothing();
}

/**
 * An example team path for every camera, left as a draft so publishing it can be part of a demo and
 * nobody's cards change until then.
 */
async function addCameraTechniques(db: Db) {
  const teamId = DEMO_TEAMS.production;
  const [mine] = await db.select().from(teamPaths).where(eq(teamPaths.teamId, teamId)).limit(1);
  if (mine) return; // the lead has made their own
  const [row] = await db.insert(teamPaths).values({ teamId, name: "Camera Techniques", family: "Camera" }).returning();
  const [path] = await db.insert(paths).values({ positionId: teamPathId(row!.id), teamId, tier: 1 }).returning();
  const lessons: [title: string, instructions: string][] = [
    ["Rule of thirds", "Put the eyes on the top third line, not in the middle."],
    ["Headroom and lead room", "A little space above, more in the direction they're facing."],
    ["Smooth pans and tilts", "Start slow, move evenly, land gently."],
    ["Pull focus on a moving speaker", "Keep the eyes sharp as they walk."],
  ];
  for (const [position, [title, instructions]] of lessons.entries()) {
    const [step] = await db.insert(steps)
      .values({ ownerTeamId: teamId, title, instructions, category: "skill" }).returning();
    await db.insert(pathSteps)
      .values({ pathId: path!.id, stepId: step!.id, position, checkpoint: position === lessons.length - 1 });
  }
}

/** Everything a brand new database starts with. */
async function loadSamples(inTx: Db, directory: Directory, today: Date) {
  const all = await createPaths(inTx);
  const { volunteer, lapsed, productionLead } = DEMO_PEOPLE;

  // What the next new reward hides. Nothing is left to chance, so every reset looks the same.
  const surprises: Extra[] = [];
  const ctx: RewardsContext = { db: inTx, directory, drawExtra: () => surprises.shift() ?? null };
  const sign = async (personId: string, path: SeededPath, stepId: number, signedAt: Date) =>
    (await signOff(ctx, { personId, pathId: path.id, stepId, signerId: productionLead, signedAt })).rewardId;
  const open = async (personId: string, rewardId: number | undefined) => {
    if (rewardId !== undefined) await openReward(ctx, personId, rewardId);
  };
  const daysAgo = (days: number) => new Date(today.getTime() - days * DAY);

  for (const person of ROSTER) {
    // One surprise per weekly check-in, enough to include any frame the person wears.
    surprises.length = 0;
    surprises.push(...EXTRAS.slice(0, person.streak ?? 0));
    if (person.frame && !surprises.some((e) => e.name === person.frame![1])) {
      surprises[0] = { kind: "frame", name: person.frame[1] };
    }
    await loadHistory(ctx, all, person, today);
    surprises.length = 0;
  }

  // Silver Camera 3 finished 13 months ago, so their yearly safety has run out.
  const [bronze, silver] = all.get(P.camera3)!;
  await inTx.insert(assignments).values({ personId: lapsed, pathId: silver!.id, assignedBy: productionLead });
  for (const path of [bronze!, silver!]) {
    for (const step of path.steps) {
      await open(lapsed, await sign(lapsed, path, step.id, addMonths(today, -13)));
    }
  }

  // One step short of Camera 3 Bronze…
  surprises.push({ kind: "frame", name: "Starlight" });
  for (const [i, step] of bronze!.steps.slice(0, -1).entries()) {
    await open(volunteer, await sign(volunteer, bronze!, step.id, daysAgo(30 - i * 7)));
  }
  // …and has just finished Graphics 1 Bronze, with that reward still waiting.
  const [graphics] = all.get(P.graphics1)!;
  const remaining = graphics!.steps.slice(2); // the first two are already signed, on Camera 3
  for (const [i, step] of remaining.entries()) {
    const last = i === remaining.length - 1;
    if (last) surprises.push({ kind: "sticker", name: "Golden headset" });
    const rewardId = await sign(volunteer, graphics!, step.id, daysAgo(remaining.length - i));
    if (!last) await open(volunteer, rewardId);
  }
}

/**
 * Loads whatever samples this database hasn't had. Returns true only when it filled an empty one.
 * All in one transaction, so a failed run can be retried.
 */
export async function seedIfEmpty({ db, directory }: { db: Db; directory: Directory }, today = new Date()): Promise<boolean> {
  let filled = false;
  await db.transaction(async (tx) => {
    const inTx = tx as unknown as Db;
    const ctx: RewardsContext = { db: inTx, directory, drawExtra: () => null };
    await runOnce(inTx, "sample-base", async () => {
      if ((await inTx.select().from(paths).limit(1)).length) return; // loaded before this was recorded
      await loadSamples(inTx, directory, today);
      filled = true;
    });
    await runOnce(inTx, "sample-camera-set", () => completeCameraSet(ctx, today));
    await runOnce(inTx, "sample-multi-team", () => addMultiTeamExample(ctx, today));
    await runOnce(inTx, "sample-rhythm", () => addSatInWeeks(inTx, today));
    await runOnce(inTx, "sample-camera-techniques", () => addCameraTechniques(inTx));
    await runOnce(inTx, "sample-showcase", () => addShowcase(ctx, today));
  });
  return filled;
}
