// A small invented church for the rule tests, separate from the sample data.

import type { Directory, Person, Position, Team } from "../src/directory.ts";

export const FAKE_PEOPLE = { filmLead: "1148", productionLead: "1036", volunteer: "1209", lapsed: "1057" } as const;
export const FAKE_TEAMS = { production: "2", film: "3", kids: "10", security: "12" } as const;
export const FAKE_POSITIONS = { audio: "8", kidsClassLeader: "26", camera3: "33" } as const;

const { filmLead, productionLead, volunteer, lapsed } = FAKE_PEOPLE;
const { film, production, kids, security } = FAKE_TEAMS;
const { camera3, audio, kidsClassLeader } = FAKE_POSITIONS;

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
