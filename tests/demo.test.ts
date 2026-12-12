// The demo walk-through in specs/001-serve-ready/quickstart.md, through the real pages.

import { and, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_POSITIONS } from "../src/demo.ts";
import { createDirectory } from "../src/directory.ts";
import * as schema from "../src/schema.ts";
import { seedIfEmpty } from "../src/seed.ts";

const { volunteer, veteran, lapsed, productionLead } = DEMO_PEOPLE;
const { camera3, graphics1, kidsClassLeader } = DEMO_POSITIONS;
// People outside Production: the Film lead reads, the Kids lead builds.
const filmLead = "1148";
const kidsLead = "1022";

const directory = createDirectory();
let opened: Awaited<ReturnType<typeof openDb>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  opened = await openDb(undefined, "memory://");
  await seedIfEmpty({ db: opened.db, directory });
  app = createApp(opened.db, directory, { drawExtra: () => null });
});
afterAll(() => opened.close());

// Sets the sign-in cookie directly, so people outside the demo picker can be used too.
async function as(personId: string) {
  return request.agent(app).set("Cookie", `sr_person=${personId}`);
}
type Agent = Awaited<ReturnType<typeof as>>;
const form = (agent: Agent, url: string, body: Record<string, string> = {}) => agent.post(url).type("form").send(body);

async function pathFor(positionId: string, tier: number) {
  const [path] = await opened.db.select().from(schema.paths)
    .where(and(eq(schema.paths.positionId, positionId), eq(schema.paths.tier, tier)));
  return path!;
}
async function stepsOf(pathId: number) {
  return (await opened.db.select().from(schema.pathSteps).where(eq(schema.pathSteps.pathId, pathId)))
    .sort((a, b) => a.position - b.position).map((s) => s.stepId);
}
async function openAll(agent: Agent) {
  const results = [];
  for (;;) {
    const match = /action="\/me\/rewards\/(\d+)\/open"/.exec((await agent.get("/me")).text);
    if (!match) return results;
    results.push((await agent.post(`/me/rewards/${match[1]}/open`).set("Accept", "application/json").expect(200)).body);
  }
}
const lastBronzeStep = async () => {
  const bronze = await pathFor(camera3, 1);
  return { bronze, stepId: (await stepsOf(bronze.id)).at(-1)! };
};

describe("demo walk-through", () => {
  let shareLink = "";

  it("shows the volunteer two cards in training and a waiting reward", async () => {
    const me = await (await as(volunteer)).get("/me").expect(200);
    expect(me.text.match(/class="card tier-0"/g)).toHaveLength(2);
    expect(me.text).toContain("A reward is waiting");
    expect(me.text).toContain("Run Camera 3 for a full service");
    expect(me.text).not.toContain("Bronze Graphics");
  });

  it("keeps a sealed card private", async () => {
    const ava = await as(volunteer);
    await form(ava, `/me/cards/${graphics1}/share`, { on: "true" }).expect(400);
    expect((await ava.get(`/me/positions/${graphics1}`)).text).not.toContain("Bronze Graphics");
  });

  it("lets the Production lead assign Silver and sign off the last Bronze step", async () => {
    const zoe = await as(productionLead);
    const team = (await zoe.get("/lead").expect(200)).text;
    for (const name of ["Ava Haddad", "Video Director", "Camera 6", "Graphics 3"]) expect(team).toContain(name);
    const silver = await pathFor(camera3, 2);
    await form(zoe, `/lead/people/${volunteer}/paths/${silver.id}/assign`).expect(303);
    const { bronze, stepId } = await lastBronzeStep();
    const res = await form(zoe, `/lead/people/${volunteer}/paths/${bronze.id}/steps/${stepId}/sign`).expect(303);
    expect(res.headers.location).toContain("note=signed");
    const screen = await zoe.get(res.headers.location!).expect(200);
    expect(screen.text).toContain("Bronze Camera 3");
    expect(screen.text).toContain("Assign Gold");
  });

  it("reveals the cards when the volunteer opens their rewards", async () => {
    const ava = await as(volunteer);
    const rewards = await openAll(ava);
    expect(rewards.flatMap((r) => r.cards.map((c: { title: string }) => c.title)).sort())
      .toEqual(["Bronze Camera 3", "Bronze Graphics 1"]);
    expect((await ava.get("/me")).text.match(/class="card tier-1[ "]/g)).toHaveLength(2);
  });

  it("shows a veteran's Diamond cards and the grouped set they add up to", async () => {
    const me = (await (await as(veteran)).get("/me").expect(200)).text;
    expect(me.match(/class="card tier-5[ "]/g)).toHaveLength(7);
    expect(me).toContain("Diamond Production Camera Team");
    expect(me).toContain('class="level rank-');
  });

  it("ranks a set by its weakest position", async () => {
    const zoe = await as(productionLead);
    const micah = (await zoe.get("/lookup/1177").expect(200)).text;
    expect(micah).toContain("Gold Production Graphics Team");
    expect((await zoe.get("/lead")).text).toContain("Diamond Camera Team");
    // Two cameras of six is not a team yet.
    expect((await zoe.get(`/lookup/${DEMO_PEOPLE.midway}`)).text).toContain("2 of 6 at Bronze");
  });

  it("counts one check-in a week", async () => {
    const ava = await as(volunteer);
    expect((await form(ava, "/me/check-in")).headers.location).toContain("note=checked");
    expect((await form(ava, "/me/check-in")).headers.location).toContain("note=already-checked");
  });

  it("shares a card publicly and takes it back", async () => {
    const ava = await as(volunteer);
    await form(ava, `/me/cards/${camera3}/share`, { on: "true" }).expect(303);
    shareLink = /href="(\/share\/[^"]+)"/.exec((await ava.get(`/me/positions/${camera3}`)).text)![1]!;
    const page = await request(app).get(shareLink).expect(200);
    expect(page.text).toContain("Ava is a Bronze Camera 3<");
    expect(page.text).not.toContain("Haddad");
    expect(page.text).not.toContain("XP");

    await form(ava, `/me/cards/${camera3}/share`, { on: "false" }).expect(303);
    await request(app).get(shareLink).expect(404);
    await form(ava, `/me/cards/${camera3}/frame`, { frame: "Holly" }).expect(403); // not collected
    await form(ava, `/me/cards/${camera3}/frame`, { frame: "Starlight" }).expect(303);
  });

  it("lets another team's leader read but not sign", async () => {
    const other = await as(filmLead);
    expect((await other.get("/lookup?q=ava+had")).text).toContain(`/lookup/${volunteer}`);
    const page = await other.get(`/lookup/${volunteer}`).expect(200);
    expect(page.text).toContain("Bronze Camera 3");
    expect(page.text).toContain("Ready");
    expect(page.text).not.toMatch(/\/steps\/\d+\/sign/);
    const { bronze, stepId } = await lastBronzeStep();
    await form(other, `/lead/people/${volunteer}/paths/${bronze.id}/steps/${stepId}/sign`).expect(403);
    await other.get(`/lead/people/${volunteer}/positions/${camera3}`).expect(403);
  });

  it("keeps volunteers out of leader pages and leaders off their own steps", async () => {
    const ava = await as(volunteer);
    await ava.get("/lead").expect(403);
    await ava.get("/lookup").expect(403);
    await ava.get(`/lead/positions/${camera3}/paths/1`).expect(403);
    const lead = await as(productionLead);
    const bronze = await pathFor(camera3, 1);
    const [first] = await stepsOf(bronze.id);
    const res = await form(lead, `/lead/people/${productionLead}/paths/${bronze.id}/steps/${first}/sign`);
    expect(res.status).toBe(400);
  });

  it("shows expired safety training, and renewing it restores Ready", async () => {
    const lead = await as(productionLead);
    const before = await lead.get(`/lookup/${lapsed}`).expect(200);
    expect(before.text).toContain("Needs refresher");
    const action = /action="(\/lead\/people\/\d+\/paths\/\d+\/steps\/\d+\/sign)"/.exec(before.text)![1]!;
    const kenji = await as(lapsed);
    expect((await kenji.get("/me")).text).toContain("Refresh me");

    await form(lead, action).expect(303);
    expect((await lead.get(`/lookup/${lapsed}`)).text).not.toContain("Needs refresher");
    expect((await openAll(kenji)).map((r) => r.xp)).toEqual([10]);
  });

  it("lets the lead reorder a path for one person", async () => {
    const lead = await as(productionLead);
    const silver = await pathFor(camera3, 2);
    const ids = await stepsOf(silver.id);
    await form(lead, `/lead/people/${volunteer}/paths/${silver.id}/order`, { stepId: String(ids[0]), move: "last" }).expect(303);
    const moved = await opened.db.select().from(schema.stepOrder).where(eq(schema.stepOrder.stepId, ids[0]!));
    expect(moved[0]!.position).toBe(ids.length - 1);
    expect(await stepsOf(silver.id)).toEqual(ids); // nobody else's order changed
  });

  it("undoes a sign-off, removing the card", async () => {
    const lead = await as(productionLead);
    const { bronze, stepId } = await lastBronzeStep();
    await form(lead, `/lead/people/${volunteer}/paths/${bronze.id}/steps/${stepId}/undo`).expect(303);
    const held = await opened.db.select().from(schema.cards).where(eq(schema.cards.personId, volunteer));
    expect(held.map((c) => c.positionId)).toEqual([graphics1]);
  });

  it("builds, copies, shares and publishes a path", async () => {
    const builder = await as(kidsLead);
    const position = kidsClassLeader;
    await form(builder, `/lead/positions/${position}/paths/2`).expect(303);
    const draft = await pathFor(position, 2);
    await form(builder, `/lead/paths/${draft.id}/publish`).expect(400); // no steps yet

    await form(builder, `/lead/paths/${draft.id}/steps`, { mode: "new", title: "Say <hello>", category: "orientation" }).expect(303);
    const [safety] = await opened.db.select().from(schema.steps).where(eq(schema.steps.title, "Yearly safety"));
    await form(builder, `/lead/paths/${draft.id}/steps`, { mode: "use", stepId: String(safety!.id) }).expect(303);
    const [mine] = await stepsOf(draft.id);
    await form(builder, `/lead/paths/${draft.id}/steps/${mine}`, { action: "down" }).expect(303);
    expect(await stepsOf(draft.id)).toEqual([safety!.id, mine]);
    // Yearly safety belongs to another team, so Kids can't rewrite it.
    await form(builder, `/lead/paths/${draft.id}/steps/${safety!.id}`, { action: "edit", title: "x", category: "skill" }).expect(403);
    const page = await builder.get(`/lead/positions/${position}/paths/2`).expect(200);
    expect(page.text).toContain("Say &#60;hello&#62;");
    expect(page.text).not.toContain("<hello>");
    await form(builder, `/lead/paths/${draft.id}/publish`).expect(303);

    const source = await pathFor(camera3, 3);
    const sourceSteps = await stepsOf(source.id);
    expect((await builder.get(`/lead/positions/${position}/paths/3?copy=${source.id}`)).text).toContain("Make a copy");
    await form(builder, `/lead/positions/${position}/copy-path`,
      { tier: "3", source: String(source.id), [`step_${sourceSteps[0]}`]: "copy" }).expect(303);
    const copied = await stepsOf((await pathFor(position, 3)).id);
    expect(copied).toHaveLength(sourceSteps.length);
    expect(copied[0]).not.toBe(sourceSteps[0]);
    expect(copied.slice(1)).toEqual(sourceSteps.slice(1));
  });

  it("answers 404 for things that don't exist", async () => {
    const lead = await as(productionLead);
    await lead.get("/lookup/999999").expect(404);
    await lead.get("/me/positions/999999").expect(404);
    await lead.get(`/lead/people/${volunteer}/positions/999999`).expect(404);
    expect((await lead.get("/nothing-here").expect(404)).text).toContain("Boop Gary");
    await request(app).get("/share/not-a-token").expect(404);
    await form(lead, "/me/rewards/999999/open").expect(404);
  });
});
