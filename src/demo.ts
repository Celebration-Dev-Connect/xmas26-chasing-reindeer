// The invented people and positions the demo is built around (see pco-data/).

export const DEMO_PEOPLE = {
  productionLead: "1036",
  volunteer: "1209", // one step short of Camera 3 Bronze
  midway: "1213", // Gold Camera 2
  multiTeam: "1137", // progressing on four teams
  veteran: "1094", // the whole Diamond Camera Team
  lapsed: "1057", // yearly safety has expired
} as const;

export const DEMO_TEAMS = { production: "2", ushers: "5", cafe: "7", kids: "10", security: "12" } as const;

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
  cashier: "22",
} as const;
