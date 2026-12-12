// The level panel. Its look changes at every rank checkpoint (the styling is in styles.css), and it
// glows a little brighter with each level in between.

import { meter } from "./parts.ts";

export const RANKS = [
  { from: 1, name: "Snowflake" },
  { from: 5, name: "Frost" },
  { from: 10, name: "Aurora" },
  { from: 15, name: "Comet" },
  { from: 20, name: "North Star" },
];

export const rankFor = (level: number) => RANKS.findLastIndex((rank) => level >= rank.from);

export const nextRank = (level: number) => RANKS[rankFor(level) + 1];

const fx = `<span class="level-fx" aria-hidden="true"></span>`;
const badge = (level: number) => `<span class="level-gem" aria-hidden="true"><span>${level}</span></span>`;

/** A dot for each level on the way to the next checkpoint. */
function climb(level: number): string {
  const rank = RANKS[rankFor(level)]!;
  const next = nextRank(level);
  if (!next) return `<p class="small muted">Top rank reached.</p>`;
  const dots = Array.from({ length: next.from - rank.from }, (_, i) => `<i class="${rank.from + i <= level ? "on" : ""}"></i>`);
  return `<div class="climb" aria-hidden="true">${dots.join("")}<b></b></div>
    <p class="small muted">${next.name} unlocks at level ${next.from}</p>`;
}

export type Progress = { level: number; xp: number; levelStart: number; nextLevelStart: number };

export function levelPanel({ level, xp, levelStart, nextLevelStart }: Progress): string {
  const index = rankFor(level);
  const next = nextRank(level);
  const climbed = next ? (level - RANKS[index]!.from) / (next.from - RANKS[index]!.from) : 1;
  return `<section class="level rank-${index}" style="--climb:${climbed.toFixed(2)}">
    ${fx}
    ${badge(level)}
    <div>
      <p class="level-number">Level ${level} <span class="level-rank">${RANKS[index]!.name}</span></p>
      ${meter(xp - levelStart, nextLevelStart - levelStart, "Progress to the next level")}
      <p class="muted small">${xp} XP, ${nextLevelStart - xp} to level ${level + 1}</p>
      ${climb(level)}
    </div>
  </section>`;
}

/** Every rank side by side, so there's something to aim for. */
export function rankLadder(level: number): string {
  const current = rankFor(level);
  const rungs = RANKS.map((rank, i) => `<div class="level mini rank-${i}" style="--climb:1">
      ${fx}
      ${badge(rank.from)}
      <div>
        <p class="level-number"><span class="level-rank">${rank.name}</span></p>
        <p class="muted small">${i === current ? "You're here" : i < current ? "Unlocked" : `Unlocks at level ${rank.from}`}</p>
      </div>
    </div>`);
  return `<details class="ranks"><summary>See all level ranks</summary>${rungs.join("")}</details>`;
}
