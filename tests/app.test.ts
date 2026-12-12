import express from "express";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { requireLeaderOf, requireUser } from "../src/auth.ts";
import { openDb, type Db } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_TEAMS } from "../src/demo.ts";
import type { Directory } from "../src/directory.ts";
import { emailOf, fakeDirectory, PEOPLE } from "./fake-directory.ts";

/** Fails the test if anything on it is used. */
const untouchable = <T>(what: string) =>
  new Proxy({}, { get: (_t, key) => { throw new Error(`used ${what}.${String(key)}`); } }) as T;

const opened = await openDb(undefined, "memory://");
const app = createApp(opened.db, fakeDirectory());
afterAll(() => opened.close());
const volunteer = PEOPLE.find((p) => p.id === DEMO_PEOPLE.volunteer)!;

describe("front page", () => {
  it("answers / without the database or Planning Center (the Launchpad health check)", async () => {
    const bare = createApp(untouchable<Db>("db"), untouchable<Directory>("directory"));
    const res = await request(bare).get("/");
    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
  });

  it("serves the stylesheet", async () => {
    expect((await request(app).get("/styles.css")).status).toBe(200);
  });
});

describe("sign-in", () => {
  it("offers the demo people", async () => {
    const res = await request(app).get("/sign-in");
    expect(res.text).toContain("Demo Volunteer");
  });

  it("signs in a demo person and remembers them", async () => {
    const agent = request.agent(app);
    const res = await agent.post("/sign-in").type("form").send({ person: DEMO_PEOPLE.volunteer });
    expect(res.status).toBe(303);
    expect(res.headers.location).toBe("/me");
    expect((await agent.get("/me")).text).toContain("Demo Volunteer");
  });

  it("signs in by email", async () => {
    const res = await request(app).post("/sign-in").type("form").send({ email: emailOf(volunteer) });
    expect(res.headers["set-cookie"]?.[0]).toContain(`sr_person=${volunteer.id}`);
  });

  it("refuses an email nobody has", async () => {
    const res = await request(app).post("/sign-in").type("form").send({ email: "nobody@example.com" });
    expect(res.status).toBe(400);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("sends signed-out visitors to sign in", async () => {
    const res = await request(app).get("/me");
    expect(res.status).toBe(303);
    expect(res.headers.location).toBe("/sign-in");
  });
});

describe("leader check", () => {
  const directory = fakeDirectory();
  const guarded = express().get("/team/:teamId", requireUser(directory),
    requireLeaderOf(directory, (req) => String(req.params.teamId)), (_req, res) => { res.send("ok"); });
  const as = (id: string) => request(guarded).get(`/team/${DEMO_TEAMS.film}`).set("Cookie", `sr_person=${id}`);

  it("lets the team's leader through and nobody else", async () => {
    expect((await as(DEMO_PEOPLE.filmLead)).status).toBe(200);
    expect((await as(DEMO_PEOPLE.productionLead)).status).toBe(403);
    expect((await as(DEMO_PEOPLE.volunteer)).status).toBe(403);
  });
});
