// Small things the route files share.

import type { Request, Response } from "express";
import { notFoundPage } from "../views/not-found.ts";

/** A positive whole number from a URL or form, or undefined. */
export function intParam(value: unknown): number | undefined {
  return typeof value === "string" && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : undefined;
}

export function notFound(res: Response): void {
  res.status(404).type("html").send(notFoundPage());
}

// The message is looked up, never taken from the address, so a link can't put words on the page.
const NOTES: Record<string, string> = {
  checked: "Checked in. A reward is waiting.",
  "already-checked": "You've already checked that in this week.",
  snowflake: "You earned this month's snowflake! A reward is waiting too.",
  added: "Added. They have the new position now.",
  created: "Added a new demo person. They're on the sign-in page too.",
  signed: "Signed off. A reward is waiting for them.",
  unchanged: "That step was already signed off.",
  undone: "Sign-off undone.",
  assigned: "Path assigned.",
  moved: "Order updated for this person.",
  framed: "Frame changed.",
  shared: "Your card is shared.",
  unshared: "Sharing is off.",
  saved: "Saved.",
  published: "Published. Volunteers can see it now.",
};

export const noteFrom = (req: Request) => NOTES[String(req.query.note ?? "")];
