// Team paths: training that belongs to a team, or a group of its positions, rather than to one
// position. "Camera Techniques" is for everyone on any camera. The rest of the app sees each as one
// more position that people hold automatically, so it gets the builder, sign-off, ranks and its own
// card without any code of its own.

import { asc } from "drizzle-orm";
import type { Db } from "./db.ts";
import type { Joinable } from "./demo-people.ts";
import { ledBy, type Directory, type Led, type Position } from "./directory.ts";
import { RuleError } from "./rewards.ts";
import { teamPaths } from "./schema.ts";
import { numbered } from "./sets.ts";

/** Who a team path is for: a numbered family of positions, or (null) everyone on the team. */
export type Scope = { family: string | null; who: string };

const everyone = (teamName: string) => `Everyone on ${teamName}`;
const all = (family: string) => `All ${family} positions`;
export const teamPathId = (row: number) => `t${row}`;

/** The groups this lead may write a team path for. */
export function scopesFor(led: Led, positions: Position[]): Scope[] {
  const real = positions.filter((p) => p.teamId === led.team.id && !p.shared);
  const mine = new Set(led.positions.map((p) => p.id));
  const families = [...new Set(real.flatMap((p) => numbered(p.name).family ?? []))]
    .filter((family) => {
      const members = real.filter((p) => numbered(p.name).family === family);
      return members.length > 1 && members.every((p) => mine.has(p.id));
    })
    .map((family) => ({ family, who: all(family) }));
  return led.whole ? [{ family: null, who: everyone(led.team.name) }, ...families] : families;
}

export async function createTeamPath(
  { db, directory }: { db: Db; directory: Directory },
  { personId, teamId, name, family }: { personId: string; teamId: string; name: unknown; family: unknown },
): Promise<string> {
  const positions = await directory.positions();
  const wanted = String(family ?? "") || null;
  const allowed = (await ledBy(directory, personId))
    .filter((led) => led.team.id === teamId)
    .flatMap((led) => scopesFor(led, positions));
  if (!allowed.some((s) => s.family === wanted)) throw new RuleError("You don't lead all of those positions.", 403);

  const title = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!title || title.length > 40) throw new RuleError("A team path needs a name of up to 40 characters.");
  if (positions.some((p) => p.teamId === teamId && p.name.toLowerCase() === title.toLowerCase())) {
    throw new RuleError("This team already has something by that name.");
  }
  const [row] = await db.insert(teamPaths).values({ teamId, name: title, family: wanted }).returning();
  return teamPathId(row!.id);
}

export function withTeamPaths(base: Joinable, db: Db): Joinable {
  let rows: (typeof teamPaths.$inferSelect)[] = [];

  async function positions(): Promise<Position[]> {
    const real = await base.positions();
    const teams = await base.teams();
    return [...real, ...rows.map((row) => ({
      id: teamPathId(row.id),
      name: row.name,
      teamId: row.teamId,
      shared: {
        covers: real
          .filter((p) => p.teamId === row.teamId && (!row.family || numbered(p.name).family === row.family))
          .map((p) => p.id),
        who: row.family ? all(row.family) : everyone(teams.find((t) => t.id === row.teamId)?.name ?? "the team"),
      },
    }))];
  }

  return {
    ...base,
    positions,
    async refresh() {
      await base.refresh();
      rows = await db.select().from(teamPaths).orderBy(asc(teamPaths.id));
    },
    async positionsOf(personId) {
      const held = await base.positionsOf(personId);
      const ids = new Set(held.map((p) => p.id));
      return [...held, ...(await positions()).filter((p) => p.shared?.covers.some((id) => ids.has(id)))];
    },
  };
}
