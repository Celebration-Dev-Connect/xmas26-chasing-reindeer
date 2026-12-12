// The collectible card, and its snowflake, which grows more elaborate with each tier.

import { TIER_NAMES } from "../rewards.ts";
import { escapeHtml } from "./layout.ts";

export function snowflake(tier: number): string {
  const branch = (y: number, size: number) => `<path d="M0 ${y}l${-size} ${-size}M0 ${y}l${size} ${-size}"/>`;
  const arm = [
    `<path d="M0 0V-40"/>`,
    branch(-24, 9),
    tier >= 2 ? branch(-14, 6) : "",
    tier >= 3 ? branch(-33, 6) : "",
    tier >= 4 ? `<path d="M0 -20L17.3 -10"/>` : "",
    tier >= 5 ? `<path class="gem" d="M0 -47l4 4-4 4-4-4z"/>` : "",
  ].join("");
  const arms = [0, 60, 120, 180, 240, 300].map((deg) => `<g transform="rotate(${deg})">${arm}</g>`).join("");
  return `<svg class="flake" viewBox="-50 -50 100 100" aria-hidden="true">${arms}</svg>`;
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
    <div class="card-art">${snowflake(tier)}</div>
    <div class="card-text">
      <p class="card-title">${escapeHtml(cardTitle(tier, positionName))}</p>
      <p class="card-team">${tier ? `${escapeHtml(teamName)} team` : "In training"}</p>
      <div class="pips" role="img" aria-label="Tier ${tier} of 5">${pips}</div>
    </div>
    ${faded ? `<p class="card-refresh">Refresh me</p>` : ""}
  </div>`;
}
