// The public card. Only a first name, position, team, tier and frame.

import { TIER_NAMES } from "../rewards.ts";
import { cardHtml } from "./card.ts";
import { escapeHtml, layout } from "./layout.ts";

export function sharePage(card: { firstName: string; positionName: string; teamName: string; tier: number; frame: string | null }): string {
  return layout({
    title: `${card.firstName}'s card`,
    body: `
      <h1>${escapeHtml(card.firstName)} is a ${TIER_NAMES[card.tier - 1]} ${escapeHtml(card.positionName)}</h1>
      <div class="hero-card">${cardHtml(card)}</div>`,
  });
}
