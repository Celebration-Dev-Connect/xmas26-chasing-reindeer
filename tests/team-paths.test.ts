// Training that a team, or a group of its positions, shares.

import { and, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "../src/demo.ts";
import { createDirectory } from "../src/directory.ts";
import * as schema from "../src/schema.ts";
import { seedIfEmpty } from "../src/seed.ts";

const directory = createDirectory();
let opened: Awaited<ReturnType<typeof openDb>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  opened = await openDb(undefined, "memory://");
  await seedIfEmpty({ db: opened.db, directory });
  app = createApp(opened.db, directory);
});
afterAll(() => opened.close());

const as = (id: string) => ({
  get: (url: string) => request(app).get(url).set("Cookie", `sr_person=${id}`),
  post: (url: string, body: object = {}) => request(app).post(url).set("Cookie", `sr_person=${id}`).type("form").send(body),
});
const join = async (firstName: string, position: string) => {
  const res = await request(app).post("/join").type("form").send({ firstName, position });
  return /sr_person=(\d+)/.exec(String(res.headers["set-cookie"]))![1]!;
};

const { productionLead: zoe, graphicsLead: chase, audioLead: robin, volunteer: ava } = DEMO_PEOPLE;
const { camera1, graphics1 } = DEMO_POSITIONS;
const { production, audio } = DEMO_TEAMS;
const create = (who: string, team: string, name: string, family = "") =>
  as(who).post(`/lead/teams/${team}/paths`, { name, family });

describe("a team path", () => {
  it("reaches everyone on a camera, and nobody else, once published", async () => {
    const made = await create(zoe, production, "Camera Craft", "Camera");
    expect(made.status).toBe(303);
    const builder = made.headers.location!;
    const id = /positions\/(t\d+)\//.exec(builder)![1]!;
    expect((await as(zoe).get(builder)).text).toContain("All Camera positions");

    await as(zoe).post(builder);
    const [path] = await opened.db.select().from(schema.paths).where(eq(schema.paths.positionId, id));
    await as(zoe).post(`/lead/paths/${path!.id}/steps`, { mode: "new", title: "Frame a two-shot", category: "skill" });

    const camera = await join("Cam", camera1);
    const graphics = await join("Gee", graphics1);
    expect((await as(camera).get("/me")).text).not.toContain("Camera Craft"); // still a draft
    await as(zoe).post(`/lead/paths/${path!.id}/publish`);

    for (const who of [camera, ava]) expect((await as(who).get("/me")).text).toContain("Camera Craft");
    expect((await as(graphics).get("/me")).text).not.toContain("Camera Craft");

    // Signed off like any other, and it earns its own card.
    const screen = await as(zoe).get(`/lead/people/${camera}/positions/${id}`);
    const sign = /action="(\/lead\/people\/\d+\/paths\/\d+\/steps\/\d+\/sign)"/.exec(screen.text)![1]!;
    expect((await as(zoe).post(sign)).headers.location).toContain("note=signed");
    const card = () => opened.db.select().from(schema.cards)
      .where(and(eq(schema.cards.personId, camera), eq(schema.cards.positionId, id)));
    expect(await card()).toMatchObject([{ tier: 1 }]);
    expect((await as(zoe).post(sign.replace(/sign$/, "undo"))).status).toBe(303);
    expect(await card()).toEqual([]);
  });

  it("can only be written by someone who leads every position it covers", async () => {
    expect((await create(chase, production, "Lower thirds", "Graphics")).status).toBe(303);
    expect((await create(chase, production, "Camera tricks", "Camera")).status).toBe(403);
    expect((await create(chase, production, "For everyone")).status).toBe(403);
    expect((await create(ava, production, "Mine", "Camera")).status).toBe(403);
    expect((await create(zoe, production, "Camera Craft", "Camera")).status).toBe(400); // taken
    expect((await create(zoe, production, "  ")).status).toBe(400);

    const page = (await as(chase).get("/lead")).text;
    expect(page).toContain("Lower thirds");
    expect(page).not.toContain("Camera Craft");
    const [theirs] = (await opened.db.select().from(schema.teamPaths)).filter((p) => p.name === "Camera Craft");
    expect((await as(chase).get(`/lead/positions/t${theirs!.id}/paths/1`)).status).toBe(403);
  });

  it("comes with a camera example, left as a draft", async () => {
    const [example] = (await opened.db.select().from(schema.teamPaths)).filter((p) => p.name === "Camera Techniques");
    const [path] = await opened.db.select().from(schema.paths).where(eq(schema.paths.positionId, `t${example!.id}`));
    expect(path!.publishedAt).toBeNull();
    expect((await as(zoe).get(`/lead/positions/t${example!.id}/paths/1`)).text).toContain("Rule of thirds");
  });
});

describe("the Audio team", () => {
  it("has two positions, two leads and no training yet", async () => {
    const positions = (await directory.positions()).filter((p) => p.teamId === audio);
    expect(positions.map((p) => p.name)).toEqual(["Front of House", "Monitors"]);
    const plans = await opened.db.select().from(schema.paths).where(eq(schema.paths.teamId, audio));
    expect(plans).toEqual([]);
    for (const lead of [chase, robin]) {
      const page = (await as(lead).get("/lead")).text;
      expect(page).toContain("<h2>Audio</h2>");
      expect(page).toContain("Front of House");
    }
  });
});
