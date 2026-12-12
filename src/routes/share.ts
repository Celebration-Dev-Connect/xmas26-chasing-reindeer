import { and, eq, isNotNull } from "drizzle-orm";
import { Router } from "express";
import type { RewardsContext } from "../rewards.ts";
import { cards, cardSettings, rewards } from "../schema.ts";
import { sharePage } from "../views/share.ts";
import { notFound } from "./http.ts";

export function shareRoutes({ db, directory }: RewardsContext): Router {
  const router = Router();

  router.get("/share/:token", async (req, res) => {
    const [setting] = await db.select().from(cardSettings).where(eq(cardSettings.shareToken, String(req.params.token)));
    if (!setting) return notFound(res);
    const opened = await db.select({ tier: cards.tier }).from(cards)
      .innerJoin(rewards, eq(rewards.id, cards.rewardId))
      .where(and(eq(cards.personId, setting.personId), eq(cards.positionId, setting.positionId), isNotNull(rewards.openedAt)));
    const person = await directory.person(setting.personId);
    const position = (await directory.positions()).find((p) => p.id === setting.positionId);
    if (!opened.length || !person || !position) return notFound(res);
    const team = (await directory.teams()).find((t) => t.id === position.teamId);

    res.type("html").send(sharePage({
      firstName: person.firstName,
      positionName: position.name,
      teamName: team?.name ?? "",
      tier: Math.max(...opened.map((c) => c.tier)),
      frame: setting.frame,
    }));
  });

  return router;
}
