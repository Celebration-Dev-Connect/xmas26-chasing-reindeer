// The invented people and positions the demo is built around (see pco-data/).

export const DEMO_PEOPLE = {
  productionLead: "1036",
  graphicsLead: "1221", // leads only the Graphics positions
  lightingLead: "1222", // a new team with no plans yet
  audioLead: "1223", // leads Audio together with the graphics lead
  showcase: "1224", // a card of every rank, across five teams
  volunteer: "1209", // one step short of Camera 3 Bronze
  midway: "1213", // Gold Camera 2
  multiTeam: "1137", // progressing on four teams
  veteran: "1094", // the whole Diamond Camera Team
  lapsed: "1057", // yearly safety has expired
} as const;

export const DEMO_TEAMS = { production: "2", worship: "1", greeting: "4", ushers: "5", cafe: "7", hospitality: "8", kids: "10", security: "12", lighting: "13", audio: "14" } as const;

export const DEMO_POSITIONS = {
  videoDirector: "34",
  camera1: "35",
  camera2: "36",
  camera3: "37",
  camera4: "38",
  camera5: "39",
  camera6: "40",
  graphics1: "41",
  graphics2: "42",
  graphics3: "43",
  kidsClassLeader: "26",
  usher: "17",
  vocals: "2",
  welcomeDesk: "16",
  host: "23",
  cashier: "22",
  lighting: "44",
} as const;

/**
 * People who lead only some of a team's positions. Planning Center has no such thing, so it lives
 * here: they see and change just these, and the team's own leads still see everything.
 */
export const POSITION_LEADS = [
  {
    personId: DEMO_PEOPLE.graphicsLead,
    teamId: DEMO_TEAMS.production,
    name: "Production Graphics",
    positionIds: [DEMO_POSITIONS.graphics1, DEMO_POSITIONS.graphics2, DEMO_POSITIONS.graphics3],
  },
];
