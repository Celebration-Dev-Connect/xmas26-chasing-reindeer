# Quickstart: check Serve Ready works

## Run locally

One terminal:

```sh
npm install        # first time only
./launchpad dev    # http://localhost:8080
```

Planning Center is mocked from `pco-data/`. After editing those files, run `./launchpad test`, and
restart the app. To start the training data over, stop the app and delete `.data/`.

## Demo walk-through (under 3 minutes)

Sample data: a Production team with Video Director, Camera 1–6 and Graphics 1–3, all five tiers of
each, one lead (Zoe), and volunteers from brand new to several Diamond cards. See
[data-model.md](data-model.md) and [contracts/http.md](contracts/http.md).

1. Sign in as Zoe; assign Ava the Silver Camera 3 path. Under My team, Training paths, edit a
   Camera 3 step too.
2. Sign off Ava's last Bronze step.
3. Sign in as Ava (private window). Both cards show "In training"; open the waiting rewards and
   expect XP, awards and two Bronze cards.
4. Check in as served and as in a service; each counts once a week, and both earn the month's snowflake. If an extra is a frame, put it on the card.
5. Share the card; open the link signed out; turn sharing off and expect 404.
6. Sign in as Rachel: seven Diamond cards and the Diamond Camera Team set. As Lydia: a Gold card with progress toward Emerald.
7. As Zoe, look up Kenji Patel: Needs Refresher. Sign the safety step again and it returns to Ready.
8. Join from the sign-in page as a Lighting Operator. As Tevinn, add a Bronze path with one step and
   publish it; the new person sees it. Sign it off and they have a reward waiting.
9. On Rachel's My cards, swipe the top card, use the arrows, then "See all".
