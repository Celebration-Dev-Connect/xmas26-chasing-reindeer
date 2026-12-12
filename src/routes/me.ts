import { randomBytes } from "node:crypto";
import { Router, type Response } from "express";
import { currentPerson, requireUser, viewer } from "../auth.ts";
import { checkIn, openReward, type RewardsContext } from "../rewards.ts";
import { cardSettings } from "../schema.ts";
import { setTitle } from "../sets.ts";
import { personView } from "../view.ts";
import { cardHtml, cardTitle } from "../views/card.ts";
import { mePage, positionPage } from "../views/me.ts";
import { intParam, noteFrom, notFound } from "./http.ts";

export function meRoutes(ctx: RewardsContext): Router {
  const router = Router();
  const signedIn = requireUser(ctx.directory);

  router.get("/me", signedIn, async (req, res) => {
    const view = await personView(ctx, currentPerson(res));
    res.type("html").send(mePage(view, viewer(res), noteFrom(req)));
  });

  /** The signed-in person's card for a position, or undefined after answering 404. */
  async function myCard(positionId: unknown, res: Response) {
    const view = await personView(ctx, currentPerson(res));
    const card = view.cards.find((c) => c.positionId === positionId);
    if (!card) notFound(res);
    return card && { view, card };
  }

  router.get("/me/positions/:positionId", signedIn, async (req, res) => {
    const found = await myCard(req.params.positionId, res);
    if (found) res.type("html").send(positionPage(found.view, found.card, viewer(res), noteFrom(req)));
  });

  router.post("/me/rewards/:id/open", signedIn, async (req, res) => {
    const id = intParam(req.params.id);
    const before = (await personView(ctx, currentPerson(res))).sets;
    const opened = id && (await openReward(ctx, currentPerson(res).id, id));
    if (!opened) return notFound(res);
    // Without JavaScript the form lands here: show the collection instead of raw data.
    if (req.accepts(["json", "html"]) === "html") return res.redirect(303, "/me");

    const sets = (await personView(ctx, currentPerson(res))).sets
      .filter((set) => set.tier > (before.find((s) => s.teamId === set.teamId && s.family === set.family)?.tier ?? 0));
    const positions = await ctx.directory.positions();
    const teams = await ctx.directory.teams();
    res.json({
      ...opened,
      sets: sets.map(setTitle),
      cards: opened.cards.map((card) => {
        const position = positions.find((p) => p.id === card.positionId);
        const positionName = position?.name ?? "";
        const teamName = teams.find((t) => t.id === position?.teamId)?.name ?? "";
        return { ...card, title: cardTitle(card.tier, positionName), html: cardHtml({ tier: card.tier, positionName, teamName }) };
      }),
    });
  });

  router.post("/me/check-in", signedIn, async (req, res) => {
    const kind = req.body?.kind === "attended" ? "attended" : "served";
    const { rewardId, snowflake } = await checkIn(ctx, currentPerson(res).id, kind);
    res.redirect(303, `/me?note=${snowflake ? "snowflake" : rewardId ? "checked" : "already-checked"}`);
  });

  async function saveCard(personId: string, positionId: string, set: { frame?: string | null; shareToken?: string | null }) {
    await ctx.db.insert(cardSettings)
      .values({ personId, positionId, ...set })
      .onConflictDoUpdate({ target: [cardSettings.personId, cardSettings.positionId], set });
  }

  router.post("/me/cards/:positionId/frame", signedIn, async (req, res) => {
    const found = await myCard(req.params.positionId, res);
    if (!found) return;
    const frame = String(req.body?.frame ?? "");
    const collected = found.view.extras.some((e) => e.kind === "frame" && e.name === frame);
    if (frame !== "none" && !collected) return res.sendStatus(403);
    await saveCard(found.view.person.id, found.card.positionId, { frame: frame === "none" ? null : frame });
    res.redirect(303, `/me/positions/${found.card.positionId}?note=framed`);
  });

  router.post("/me/cards/:positionId/share", signedIn, async (req, res) => {
    const found = await myCard(req.params.positionId, res);
    if (!found) return;
    const on = req.body?.on === "true";
    if (on && !found.card.tier) return res.status(400).send("Earn Bronze before sharing this card.");
    const shareToken = on ? (found.card.shareToken ?? randomBytes(16).toString("base64url")) : null;
    await saveCard(found.view.person.id, found.card.positionId, { shareToken });
    res.redirect(303, `/me/positions/${found.card.positionId}?note=${on ? "shared" : "unshared"}`);
  });

  return router;
}
