// Demo-level sign-in: a cookie holding a Planning Center person id. Anyone could forge it, which is
// acceptable only because every person here is invented.

import type { Request, RequestHandler, Response } from "express";
import { fullName, type Directory, type Person } from "./directory.ts";
import type { Viewer } from "./views/layout.ts";

const COOKIE = "sr_person";

export function signedInId(req: Request): string | undefined {
  const match = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)`).exec(req.headers.cookie ?? "");
  return match?.[1];
}

export function signIn(res: Response, personId: string): void {
  res.cookie(COOKIE, personId, { httpOnly: true, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
}

export function signOut(res: Response): void {
  res.clearCookie(COOKIE);
}

/** The person requireUser found for this request. */
export const currentPerson = (res: Response) => res.locals.person as Person;

/** The same person, as the page header needs them. */
export const viewer = (res: Response): Viewer => ({
  name: fullName(currentPerson(res)),
  leader: res.locals.leader as boolean,
});

export function requireUser(directory: Directory): RequestHandler {
  return async (req, res, next) => {
    const id = signedInId(req);
    const person = id ? await directory.person(id) : undefined;
    if (!person) {
      signOut(res);
      return res.redirect(303, "/sign-in");
    }
    res.locals.person = person;
    res.locals.leader = (await directory.teams()).some((t) => t.leaderIds.includes(person.id));
    next();
  };
}

export async function leadsTeam(directory: Directory, personId: string, teamId: string): Promise<boolean> {
  const team = (await directory.teams()).find((t) => t.id === teamId);
  return team?.leaderIds.includes(personId) ?? false;
}

/** Use after requireUser. 404 when there's no such team, 403 when the person doesn't lead it. */
export function requireLeaderOf(
  directory: Directory,
  teamIdOf: (req: Request) => string | undefined | Promise<string | undefined>,
): RequestHandler {
  return async (req, res, next) => {
    const teamId = await teamIdOf(req);
    if (!teamId) return res.sendStatus(404);
    if (!(await leadsTeam(directory, currentPerson(res).id, teamId))) return res.sendStatus(403);
    next();
  };
}

/** Use after requireUser: any team's leader may look people up. */
export const requireAnyLeader: RequestHandler = (_req, res, next) => {
  if (!res.locals.leader) return res.sendStatus(403);
  next();
};
