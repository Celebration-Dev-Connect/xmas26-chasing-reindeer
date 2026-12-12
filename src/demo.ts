// The invented people and positions the demo is built around (see pco-data/).

export const DEMO_PEOPLE = {
  filmLead: "1148",
  productionLead: "1036",
  volunteer: "1209", // one step short of Camera 3 Bronze
  lapsed: "1057", // yearly safety has expired
} as const;

export const DEMO_TEAMS = { production: "2", film: "3", kids: "10", security: "12" } as const;

export const DEMO_POSITIONS = { audio: "8", kidsClassLeader: "26", camera3: "33" } as const;
