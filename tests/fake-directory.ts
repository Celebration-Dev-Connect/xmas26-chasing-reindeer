// A small invented church, so tests run without Planning Center. Uses the demo ids.

import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "../src/demo.ts";
import type { Directory, Person, Position, Team } from "../src/directory.ts";

const { filmLead, productionLead, volunteer, lapsed } = DEMO_PEOPLE;
const { film, production, kids, security } = DEMO_TEAMS;
const { camera3, audio, kidsClassLeader } = DEMO_POSITIONS;

export const PEOPLE: Person[] = [
  { id: filmLead, firstName: "Film", lastName: "Lead" },
  { id: productionLead, firstName: "Production", lastName: "Lead" },
  { id: volunteer, firstName: "Demo", lastName: "Volunteer" },
  { id: lapsed, firstName: "Lapsed", lastName: "Volunteer" },
];

export const TEAMS: Team[] = [
  { id: film, name: "Film", memberIds: [filmLead, volunteer, lapsed], leaderIds: [filmLead] },
  { id: production, name: "Production", memberIds: [productionLead, volunteer], leaderIds: [productionLead] },
  { id: kids, name: "Celebration Kids", memberIds: [], leaderIds: [productionLead] },
  { id: security, name: "Security", memberIds: [], leaderIds: [productionLead] },
];

export const POSITIONS: Position[] = [
  { id: camera3, name: "Camera 3 Operator", teamId: film },
  { id: audio, name: "Audio", teamId: production },
  { id: kidsClassLeader, name: "Class Leader", teamId: kids },
];

export const HELD: Record<string, string[]> = {
  [volunteer]: [camera3, audio],
  [lapsed]: [camera3],
};

export const emailOf = (p: Person) => `${p.firstName}.${p.lastName}@example.com`.toLowerCase();

export function fakeDirectory(held: Record<string, string[]> = HELD): Directory {
  return {
    teams: async () => TEAMS,
    positions: async () => POSITIONS,
    person: async (id) => PEOPLE.find((p) => p.id === id),
    search: async (name) => PEOPLE.filter((p) => `${p.firstName} ${p.lastName}`.toLowerCase().includes(name.toLowerCase())),
    findByEmail: async (email) => PEOPLE.find((p) => emailOf(p) === email.toLowerCase()),
    positionsOf: async (personId) => POSITIONS.filter((p) => held[personId]?.includes(p.id)),
  };
}
