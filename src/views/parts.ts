// Pieces shared by the screens.

import { CATEGORY_XP } from "../rewards.ts";
import type { StepView } from "../view.ts";
import { escapeHtml } from "./layout.ts";

export const day = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "America/Edmonton" }).format(date);

export const categoryName = (category: string) => category[0]!.toUpperCase() + category.slice(1);

export function meter(done: number, total: number, label: string): string {
  return `<div class="meter" role="progressbar" aria-label="${escapeHtml(label)}" aria-valuemin="0"
    aria-valuemax="${total}" aria-valuenow="${done}"><span style="width:${total ? Math.round((done / total) * 100) : 0}%"></span></div>`;
}

export function button(action: string, label: string, fields: Record<string, string> = {}, className = ""): string {
  const hidden = Object.entries(fields)
    .map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}" />`)
    .join("");
  return `<form method="post" action="${escapeHtml(action)}" class="inline">${hidden}<button class="${className}" type="submit">${escapeHtml(label)}</button></form>`;
}

const STATE = { open: "Not yet", done: "Done", expiring: "Expires soon", expired: "Expired" };

/** Rows of a table on a wide screen, cards on a phone (styles.css). */
export function stepList(
  steps: StepView[],
  { reached, actions }: { reached?: (stepId: number) => boolean; actions?: (step: StepView) => string } = {},
): string {
  const items = steps.map((step) => {
    const flag = step.checkpoint
      ? `<span class="flag${reached?.(step.id) ? " reached" : ""}">${reached?.(step.id) ? "Checkpoint reached" : "Checkpoint"}</span>`
      : "";
    const signed = step.signed ? `Signed off by ${escapeHtml(step.signed.by)}, ${day(step.signed.at)}` : "";
    return `<li class="step ${step.status}">
      <div class="c-title">
        <p class="step-title">${escapeHtml(step.title)} ${flag}</p>
        ${step.instructions ? `<p class="small">${escapeHtml(step.instructions)}</p>` : ""}
      </div>
      <p class="c-meta muted small">${categoryName(step.category)}, ${CATEGORY_XP[step.category]} XP</p>
      <p class="c-signed muted small">${signed}</p>
      <span class="state">${STATE[step.status]}</span>
      <div class="c-actions">${actions?.(step) ?? ""}</div>
    </li>`;
  });
  const head = `<li class="step-head" aria-hidden="true"><span>Step</span><span>Category</span><span>Signed off</span><span>Status</span><span></span></li>`;
  return items.length
    ? `<ol class="steps${actions ? " with-actions" : ""}">${head}${items.join("")}</ol>`
    : `<p class="muted">No steps yet.</p>`;
}
