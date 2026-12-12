// How grouped ranks look: a medal, the title, and a slot for each position.

import { setTitle, type PositionSet } from "../sets.ts";
import { TIER_NAMES } from "../rewards.ts";
import { crest } from "./card.ts";
import { escapeHtml } from "./layout.ts";

function progress(set: PositionSet): string {
  const total = set.members.length;
  if (set.lapsed) return "A card in this set needs a refresher.";
  if (set.tier === TIER_NAMES.length) return `All ${total} at Diamond. The set is complete.`;
  const reached = set.members.filter((m) => m.tier > set.tier).length;
  return `${reached} of ${total} at ${TIER_NAMES[set.tier]}`;
}

export function setPanels(sets: PositionSet[]): string {
  return sets.map((set) => {
    const slots = set.members.map((m) => {
      const rank = m.tier ? TIER_NAMES[m.tier - 1]! : "not yet";
      return `<li class="tier-${m.tier}" title="${escapeHtml(m.name)}: ${rank}" aria-label="${escapeHtml(m.name)}: ${rank}">${m.number}</li>`;
    }).join("");
    return `<section class="set tier-${set.tier}${set.tier ? " earned" : ""}${set.lapsed ? " lapsed" : ""}">
      <div class="set-medal">${crest(set.tier)}</div>
      <div>
        <p class="set-title">${escapeHtml(setTitle(set))}</p>
        <ol class="set-slots">${slots}</ol>
        <p class="muted small">${progress(set)}</p>
      </div>
    </section>`;
  }).join("");
}

/** Just the ranks already earned, for tight spots like the team tracker. */
export const setChips = (sets: PositionSet[]) =>
  sets.filter((set) => set.tier)
    .map((set) => `<span class="set-chip tier-${set.tier}">${TIER_NAMES[set.tier - 1]} ${escapeHtml(set.family)} Team</span>`)
    .join("");
