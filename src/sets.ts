// Grouped ranks. Positions numbered alike on one team ("Camera 1" to "Camera 6") form a set, and a
// person's set rank is the lowest rank they hold across all of them.

import type { Position } from "./directory.ts";
import { TIER_NAMES } from "./rewards.ts";

export type Held = { tier: number; lapsed?: boolean };

export type PositionSet = {
  teamId: string;
  teamName: string;
  family: string;
  members: { positionId: string; number: number; name: string; tier: number; lapsed: boolean }[];
  /** 0 until every position in the set has at least Bronze. */
  tier: number;
  lapsed: boolean;
};

/** Only the sets this person has started: they hold at least one of the positions. */
/** "Camera 3" is number 3 of the Camera family. Other names belong to none. */
export function numbered(name: string): { family?: string; number?: string } {
  const [, family, number] = /^(.*\S)\s+(\d+)$/.exec(name) ?? [];
  return { family, number };
}

export function positionSets(
  positions: Position[],
  teamName: (teamId: string) => string,
  held: Map<string, Held>,
): PositionSet[] {
  const families = new Map<string, PositionSet>();
  for (const position of positions) {
    const { family, number } = numbered(position.name);
    if (!family || position.shared) continue;
    const key = `${position.teamId}:${family}`;
    const set = families.get(key) ??
      { teamId: position.teamId, teamName: teamName(position.teamId), family, members: [], tier: 0, lapsed: false };
    const mine = held.get(position.id);
    set.members.push({
      positionId: position.id, number: Number(number), name: position.name,
      tier: mine?.tier ?? 0, lapsed: Boolean(mine?.lapsed),
    });
    families.set(key, set);
  }
  return [...families.values()]
    .filter((set) => set.members.length > 1 && set.members.some((m) => held.has(m.positionId)))
    .map((set) => ({
      ...set,
      members: set.members.sort((a, b) => a.number - b.number),
      tier: Math.min(...set.members.map((m) => m.tier)),
      lapsed: set.members.some((m) => m.lapsed),
    }));
}

/** "Diamond Production Camera Team", or without the rank while it's still being collected. */
export const setTitle = (set: PositionSet) =>
  [TIER_NAMES[set.tier - 1], set.teamName, set.family, "Team"].filter(Boolean).join(" ");
