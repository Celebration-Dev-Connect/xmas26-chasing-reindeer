// Training data only. People, teams and positions come from Planning Center, so their ids are
// stored as text. To change a table, edit it here and add a migration in migrations.ts; never edit an
// old one. Meaning of each table: specs/001-serve-ready/data-model.md

import { boolean, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";

export type Category = "orientation" | "shadowing" | "skill" | "safety" | "milestone";
export type Extra = { kind: "frame" | "sticker" | "note"; name: string };

const time = (name: string) => timestamp(name, { withTimezone: true });

export const paths = pgTable("paths", {
  id: serial("id").primaryKey(),
  positionId: text("position_id").notNull(),
  teamId: text("team_id").notNull(),
  tier: integer("tier").notNull(), // 1 Bronze … 5 Diamond
  publishedAt: time("published_at"), // null while a draft
  archived: boolean("archived").notNull().default(false),
});

export const steps = pgTable("steps", {
  id: serial("id").primaryKey(),
  ownerTeamId: text("owner_team_id").notNull(),
  title: text("title").notNull(),
  category: text("category").$type<Category>().notNull(),
  instructions: text("instructions").notNull().default(""),
  validMonths: integer("valid_months"),
  archived: boolean("archived").notNull().default(false),
});

export const pathSteps = pgTable(
  "path_steps",
  {
    pathId: integer("path_id").notNull(),
    stepId: integer("step_id").notNull(),
    position: integer("position").notNull(),
    checkpoint: boolean("checkpoint").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.pathId, t.stepId] })],
);

export const assignments = pgTable(
  "assignments",
  { personId: text("person_id").notNull(), pathId: integer("path_id").notNull(), assignedBy: text("assigned_by").notNull() },
  (t) => [primaryKey({ columns: [t.personId, t.pathId] })],
);

export const stepOrder = pgTable(
  "step_order",
  {
    personId: text("person_id").notNull(),
    pathId: integer("path_id").notNull(),
    stepId: integer("step_id").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.pathId, t.stepId] })],
);

export const completions = pgTable(
  "completions",
  {
    personId: text("person_id").notNull(),
    stepId: integer("step_id").notNull(),
    signedBy: text("signed_by").notNull(),
    signedTeamId: text("signed_team_id").notNull(),
    signedAt: time("signed_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.stepId] })],
);

export const cards = pgTable(
  "cards",
  {
    personId: text("person_id").notNull(),
    positionId: text("position_id").notNull(),
    tier: integer("tier").notNull(),
    awardedAt: time("awarded_at").notNull(),
    rewardId: integer("reward_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.positionId, t.tier] })],
);

export const checkpoints = pgTable(
  "checkpoints",
  {
    personId: text("person_id").notNull(),
    pathId: integer("path_id").notNull(),
    stepId: integer("step_id").notNull(),
    rewardId: integer("reward_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.pathId, t.stepId] })],
);

export const cardSettings = pgTable(
  "card_settings",
  {
    personId: text("person_id").notNull(),
    positionId: text("position_id").notNull(),
    shareToken: text("share_token"),
    frame: text("frame"),
  },
  (t) => [primaryKey({ columns: [t.personId, t.positionId] })],
);

export const xpEvents = pgTable("xp_events", {
  id: serial("id").primaryKey(),
  personId: text("person_id").notNull(),
  amount: integer("amount").notNull(),
  sourceKey: text("source_key").notNull().unique(),
  rewardId: integer("reward_id").notNull(),
});

export const rewards = pgTable("rewards", {
  id: serial("id").primaryKey(),
  personId: text("person_id").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
  openedAt: time("opened_at"), // null while sealed
  extra: jsonb("extra").$type<Extra>(),
});

export const awards = pgTable(
  "awards",
  { personId: text("person_id").notNull(), kind: text("kind").notNull(), rewardId: integer("reward_id").notNull() },
  (t) => [primaryKey({ columns: [t.personId, t.kind] })],
);

export const checkins = pgTable(
  "checkins",
  {
    personId: text("person_id").notNull(),
    week: text("week").notNull(), // the Monday, YYYY-MM-DD
    served: boolean("served").notNull().default(true),
    attended: boolean("attended").notNull().default(false), // sat in a service
  },
  (t) => [primaryKey({ columns: [t.personId, t.week] })],
);

/** Demo users added from the sign-in page. Everyone else comes from the invented Planning Center. */
export const demoPeople = pgTable("demo_people", {
  id: serial("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull().default(""),
  positionId: text("position_id").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
});

/** Training for a team rather than a position. Its paths use "t<id>" as their position id. */
export const teamPaths = pgTable("team_paths", {
  id: serial("id").primaryKey(),
  teamId: text("team_id").notNull(),
  name: text("name").notNull(),
  family: text("family"), // "Camera" for every Camera position; null for the whole team
  createdAt: time("created_at").notNull().defaultNow(),
});

/** Positions a lead has given someone from My team. */
export const addedPositions = pgTable(
  "added_positions",
  {
    personId: text("person_id").notNull(),
    positionId: text("position_id").notNull(),
    addedBy: text("added_by").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.positionId] })],
);
