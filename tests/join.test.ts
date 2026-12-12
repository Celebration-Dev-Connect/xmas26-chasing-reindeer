// The two new leads, and people who add themselves while the app is running.

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_POSITIONS } from "../src/demo.ts";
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
  expect(res.status).toBe(303);
  return /sr_person=(\d+)/.exec(String(res.headers["set-cookie"]))![1]!;
};

const { graphicsLead, lightingLead } = DEMO_PEOPLE;
const { graphics1, camera1, lighting } = DEMO_POSITIONS;

describe("someone who joins the demo", () => {
  it("is signed in, listed, searchable and on their lead's tracker", async () => {
    const id = await join("Judge <Judy>", graphics1);
    const me = await as(id).get("/me");
    expect(me.text).toContain("Judge &#60;Judy&#62;");
    expect(me.text).not.toContain("<Judy>");
    expect(me.text).toContain("Graphics 1");

    expect((await request(app).get("/sign-in")).text).toContain("Joined the demo");
    expect((await request(app).post("/sign-in").type("form").send({ person: id })).status).toBe(303);
    expect((await as(graphicsLead).get("/lookup?q=judge")).text).toContain(`/lookup/${id}`);
    expect((await as(graphicsLead).get("/lead")).text).toContain(`/lead/people/${id}/positions/${graphics1}`);
  });

  it("can be signed off and earn something straight away", async () => {
    const id = await join("Pat", graphics1);
    const screen = await as(graphicsLead).get(`/lead/people/${id}/positions/${graphics1}`);
    const action = /action="(\/lead\/people\/\d+\/paths\/\d+\/steps\/\d+\/sign)"/.exec(screen.text)![1]!;
    expect((await as(graphicsLead).post(action)).headers.location).toContain("note=signed");
    expect((await as(id).get("/me")).text).toContain("A reward is waiting");

    // and the same lead can take it back
    expect((await as(graphicsLead).post(action.replace(/sign$/, "undo"))).status).toBe(303);
    expect((await as(id).get("/me")).text).not.toContain("A reward is waiting");
  });

  it("needs a name and a real position", async () => {
    for (const body of [{ firstName: "  ", position: graphics1 }, { firstName: "Sam", position: "nope" }]) {
      expect((await request(app).post("/join").type("form").send(body)).status).toBe(400);
    }
  });
});

describe("serve one, sit one", () => {
  it("takes both check-ins in a week and awards the month's snowflake", async () => {
    const id = await join("Sunny", graphics1);
    const check = (kind: string) => as(id).post("/me/check-in", { kind });
    expect((await check("served")).headers.location).toContain("note=checked");
    expect((await check("attended")).headers.location).toContain("note=snowflake");
    expect((await check("attended")).headers.location).toContain("note=already-checked");
    const page = (await as(id).get("/me")).text;
    expect(page).toContain("snowflake is yours");
    expect(page).toContain("❄ ");
  });
});

describe("the Production Graphics lead", () => {
  it("sees and changes only the Graphics positions", async () => {
    const page = (await as(graphicsLead).get("/lead")).text;
    expect(page).toContain("<h2>Production Graphics</h2>");
    expect(page).toContain("Graphics 3");
    expect(page).not.toContain("Camera");
    expect((await as(graphicsLead).get(`/lead/positions/${graphics1}/paths/1`)).status).toBe(200);
    expect((await as(graphicsLead).get(`/lead/positions/${camera1}/paths/1`)).status).toBe(403);
    expect((await as(graphicsLead).get(`/lead/people/${DEMO_PEOPLE.veteran}/positions/${camera1}`)).status).toBe(403);
  });
});

describe("the Lighting lead", () => {
  it("starts with no plans, builds one, and new people get it", async () => {
    const plans = await opened.db.select().from(schema.paths);
    expect(plans.filter((p) => p.positionId === lighting)).toHaveLength(0);
    expect((await as(lightingLead).get("/lead")).text).toContain("No one serves here yet");

    const volunteer = await join("Lux", lighting);
    await as(lightingLead).post(`/lead/positions/${lighting}/paths/1`);
    const path = (await opened.db.select().from(schema.paths)).find((p) => p.positionId === lighting)!;
    await as(lightingLead).post(`/lead/paths/${path.id}/steps`,
      { mode: "new", title: "Find the house lights", category: "orientation" });
    await as(lightingLead).post(`/lead/paths/${path.id}/publish`);

    expect((await as(volunteer).get("/me")).text).toContain("Find the house lights");
    expect((await as(lightingLead).get("/lead")).text).toContain("Lux");
  });
});

describe("a lead adding someone", () => {
  const add = (lead: string, name: string, position: string) => as(lead).post("/lead/people", { name, position });
  const frontOfHouse = "45";

  it("creates a new demo person from a new name", async () => {
    expect((await add(graphicsLead, "Dana Demo", frontOfHouse)).headers.location).toContain("note=created");
    expect((await as(graphicsLead).get("/lead")).text).toContain("Dana Demo");
    expect((await request(app).get("/sign-in")).text).toContain("Dana Demo");
  });

  it("gives someone already here another position, and its plan", async () => {
    const { productionLead, volunteer } = DEMO_PEOPLE;
    expect((await add(productionLead, "ava haddad", camera1)).headers.location).toContain("note=added");
    const me = (await as(volunteer).get("/me")).text;
    expect(me).toContain(`/me/positions/${camera1}`);
    expect((await add(productionLead, "Ava Haddad", camera1)).status).toBe(400); // already there
  });

  it("is only for positions they lead", async () => {
    expect((await add(graphicsLead, "Dana Demo", camera1)).status).toBe(403);
    expect((await add(DEMO_PEOPLE.volunteer, "Dana Demo", graphics1)).status).toBe(403);
    expect((await add(graphicsLead, "  ", graphics1)).status).toBe(400);
  });
});
