// A mock of Planning Center. People, teams, positions and leaders come from the invented records in
// pco-data/, read from disk. The app never contacts Planning Center, real or practice.
// Everything goes through the Directory type, so a real client could replace this later.

import { readFileSync } from "node:fs";
import { POSITION_LEADS } from "./demo.ts";

export type Person = { id: string; firstName: string; lastName: string };
/** Someone who leads just some of a team's positions, under their own name for them. */
export type PositionLead = { personId: string; name: string; positionIds: string[] };

export type Team = { id: string; name: string; memberIds: string[]; leaderIds: string[]; positionLeads?: PositionLead[] };
export type Position = {
  id: string;
  name: string;
  teamId: string;
  /** Set on a team path: not a position people are scheduled in, but one they hold by holding these. */
  shared?: { covers: string[]; who: string };
};

export type Directory = {
  teams(): Promise<Team[]>;
  positions(): Promise<Position[]>;
  person(id: string): Promise<Person | undefined>;
  search(name: string): Promise<Person[]>;
  findByEmail(email: string): Promise<Person | undefined>;
  positionsOf(personId: string): Promise<Position[]>;
};

export const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();

/** A team, or part of one, that somebody leads. */
export type Led = { team: Team; name: string; whole: boolean; positions: Position[] };

export async function ledBy(directory: Directory, personId: string): Promise<Led[]> {
  const positions = await directory.positions();
  return (await directory.teams()).flatMap((team): Led[] => {
    const theirs = positions.filter((p) => p.teamId === team.id);
    if (team.leaderIds.includes(personId)) return [{ team, name: team.name, whole: true, positions: theirs }];
    return (team.positionLeads ?? [])
      .filter((lead) => lead.personId === personId)
      .map((lead) => ({
        team, name: lead.name, whole: false,
        // Their positions, and any team path written for those alone.
        positions: theirs.filter((p) => p.shared
          ? p.shared.covers.every((id) => lead.positionIds.includes(id))
          : lead.positionIds.includes(p.id)),
      }));
  });
}

/** The ids of every position they lead. */
export const ledPositionIds = async (directory: Directory, personId: string) =>
  new Set((await ledBy(directory, personId)).flatMap((led) => led.positions.map((p) => p.id)));

type DataRecord = { id: string; attributes: Record<string, unknown>; relationships: Record<string, unknown> };

const read = (file: string): DataRecord[] =>
  JSON.parse(readFileSync(new URL(`../pco-data/${file}.json`, import.meta.url), "utf8"));

const text = (record: DataRecord, name: string) => String(record.attributes[name] ?? "");
const link = (record: DataRecord, name: string) => String(record.relationships[name] ?? "");

function load() {
  const people = read("people/Person").map((r) => ({
    id: r.id,
    firstName: text(r, "first_name"),
    lastName: text(r, "last_name"),
  }));
  const leaders = read("services/TeamLeader");
  const teams: Team[] = read("services/Team").map((r) => ({
    id: r.id,
    name: text(r, "name"),
    memberIds: (r.relationships.people as string[] | undefined) ?? [],
    leaderIds: leaders.filter((l) => link(l, "team") === r.id).map((l) => link(l, "person")),
    positionLeads: POSITION_LEADS.filter((l) => l.teamId === r.id)
      .map(({ personId, name, positionIds }) => ({ personId, name, positionIds })),
  }));
  const positions: Position[] = read("services/TeamPosition").map((r) => ({
    id: r.id,
    name: text(r, "name"),
    teamId: link(r, "team"),
  }));
  return {
    people: new Map(people.map((p) => [p.id, p])),
    sorted: [...people].sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName)),
    emails: new Map(read("people/Email").map((r) => [text(r, "address").toLowerCase(), link(r, "person")])),
    teams,
    positions,
    assignments: read("services/PersonTeamPositionAssignment").map((r) => ({
      personId: link(r, "person"),
      positionId: link(r, "team_position"),
    })),
  };
}

let data: ReturnType<typeof load> | undefined;

export function createDirectory(): Directory {
  const records = () => (data ??= load());
  return {
    teams: async () => records().teams,
    positions: async () => records().positions,
    person: async (id) => records().people.get(id),

    async search(name) {
      const term = name.trim().toLowerCase();
      if (!term) return [];
      return records().sorted.filter((p) => fullName(p).toLowerCase().includes(term)).slice(0, 100);
    },

    async findByEmail(email) {
      const id = records().emails.get(email.trim().toLowerCase());
      return id ? records().people.get(id) : undefined;
    },

    async positionsOf(personId) {
      const held = new Set(records().assignments.filter((a) => a.personId === personId).map((a) => a.positionId));
      return records().positions.filter((p) => held.has(p.id));
    },
  };
}
