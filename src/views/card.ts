// The collectible card. Its crest is forged from faceted pieces and grows grander with each tier.
// The layers are stacked in 3D; public/card.js tilts them to the finger or mouse.

import { TIER_NAMES } from "../rewards.ts";
import { escapeHtml } from "./layout.ts";

type Point = [number, number];

const shape = (tone: "hi" | "mid" | "lo", points: Point[]) =>
  `<path class="${tone}" d="M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z"/>`;

/** A blade with one lit face and one shaded face, which is what makes it look solid. */
const blade = (base: Point, tip: Point, upper: Point, lower: Point) =>
  shape("hi", [base, upper, tip]) + shape("lo", [base, tip, lower]);

const mirrored = (half: string) => `${half}<g transform="scale(-1 1)">${half}</g>`;

/** Point i of a pointy-topped hexagon. */
const hex = (i: number, radius: number): Point => [
  radius * Math.sin((i * Math.PI) / 3),
  -radius * Math.cos((i * Math.PI) / 3),
];

const bevel = ["hi", "mid", "lo", "lo", "mid", "hi"] as const;
const ring = bevel
  .map((tone, i) => shape(tone, [hex(i, 32), hex(i + 1, 32), hex(i + 1, 25), hex(i, 25)]))
  .join("");

const sideBlades = mirrored(blade([29, 0], [47, 1], [31, -8], [31, 8]));

const wings = mirrored(
  blade([26, -12], [57, -38], [31, -28], [36, -8]) +
    blade([29, -3], [59, -17], [38, -15], [37, 6]) +
    blade([29, 9], [53, 6], [39, 1], [32, 18]),
);

const crown = blade([0, -30], [0, -58], [-7, -42], [7, -42]) + mirrored(blade([13, -28], [22, -50], [10, -40], [22, -35]));

const shard = (x: number, y: number, size: number) =>
  `<g class="shard">${blade([x, y + size], [x, y - size], [x - size * 0.6, y], [x + size * 0.6, y])}</g>`;

const shards = shard(0, 46, 10) + shard(-23, 41, 6) + shard(23, 41, 6) + shard(-46, 28, 4) + shard(46, 28, 4);

function snowflake(tier: number): string {
  const branch = (y: number, size: number) => `<path d="M0 ${y}l${-size} ${-size}M0 ${y}l${size} ${-size}"/>`;
  const arm = `<path d="M0 0V-38"/>${branch(-22, 10)}${tier >= 3 ? branch(-11, 7) : ""}`;
  const arms = [0, 60, 120, 180, 240, 300].map((deg) => `<g transform="rotate(${deg})">${arm}</g>`).join("");
  return `<g class="flake" transform="scale(0.5)">${arms}</g>`;
}

export function crest(tier: number): string {
  return `<svg class="card-crest" viewBox="-60 -60 120 120" aria-hidden="true">
    ${tier >= 3 ? wings : ""}
    ${tier >= 2 ? sideBlades : ""}
    ${tier >= 4 ? crown : ""}
    <path class="core" d="M${[0, 1, 2, 3, 4, 5].map((i) => hex(i, 26).map((n) => n.toFixed(1)).join(" ")).join("L")}Z"/>
    ${tier ? ring : ""}
    ${snowflake(tier)}
    ${tier >= 5 ? shards : ""}
  </svg>`;
}

export const cardTitle = (tier: number, position: string) => (tier ? `${TIER_NAMES[tier - 1]} ${position}` : position);

export type CardFace = {
  tier: number;
  positionName: string;
  teamName: string;
  faded?: boolean;
  frame?: string | null;
};

export function cardHtml({ tier, positionName, teamName, faded, frame }: CardFace): string {
  const classes = ["card", `tier-${tier}`, faded ? "faded" : "", frame ? `frame-${frame.toLowerCase()}` : ""];
  const pips = TIER_NAMES.map((_, i) => `<i class="${i < tier ? "on" : ""}"></i>`).join("");
  return `<div class="${classes.filter(Boolean).join(" ")}">
    <div class="card-body">
      <div class="card-face"><div class="card-art"></div></div>
      <div class="card-glare" aria-hidden="true"></div>
      ${crest(tier)}
      <div class="card-text">
        <p class="card-title">${escapeHtml(cardTitle(tier, positionName))}</p>
        <p class="card-team">${tier ? `${escapeHtml(teamName)} team` : "In training"}</p>
        <div class="pips" role="img" aria-label="Tier ${tier} of 5">${pips}</div>
      </div>
      ${faded ? `<p class="card-refresh">Refresh me</p>` : ""}
    </div>
  </div>`;
}
