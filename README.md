# Serve Ready

## Our pitch

**Volunteer training that feels like collecting cards.** A hackathon prototype for our church by
team Chasing Reindeer.

### The problem

Volunteer training lives in a different spreadsheet for every serving team. Teams can't reuse each
other's training, and a leader on a Sunday morning can't tell what a volunteer is trained to do.

### The pitch

- **Training paths a team builds once and reuses**, organized by team, position and tier.
- **Leads sign off steps as they happen**, and any leader can look a volunteer up.
- **Refreshers** for training that expires, like yearly safety.
- **Every position is a collectible card:** Bronze → Silver → Gold → Emerald → Diamond. Earn the
  right to say "I am a Diamond Camera 3 Operator".
- **Sealed rewards** to open, with XP, awards and the occasional cosmetic surprise.
- **Serve one, sit one:** check in that you served or sat in a service. A streak survives one week off,
  and a month with both earns a snowflake to keep. No leaderboards.

Built for Team Leads on every serving team (production, kids, hospitality, parking…) and for new and
existing volunteers. Planning Center stays the source of people and teams; this only tracks training.
(The prototype mocks Planning Center with an invented church and never contacts the real one.)

Full details: [feature spec](specs/001-serve-ready/spec.md)

---

## Try it (3 minutes)

Run `./launchpad dev` (or open your live link), then pick a demo person on the sign-in page.

1. **Ava** (just starting): open the waiting reward.
2. **Zoe** (Production lead): My team → Ava's Camera 3 → **Sign off** the last Bronze step.
3. **Ava** again: open the reward for that Bronze card, tap **I served**, and share the card.
   (On **Rachel**, tap **I was in a service** to finish this month's snowflake.)
4. **Emma** (four teams): cards from Production, Celebration Kids, Cafe and Ushers.
5. **Rachel** (veteran): seven Diamond cards and the Diamond Production Camera Team set. **Lydia** (part way): a Gold card and progress bars.
6. **Zoe**: Look up → "Kenji Patel". Yearly safety has expired: **Sign again** and they're Ready.

The sample team is Production: Video Director, Camera 1–6 and Graphics 1–3, each with all five
tiers already planned.

**Show off a full collection:** **Holly** holds a card of every rank across five teams, all of
Production at Diamond, and is past level 20.

**Build a plan from scratch:** sign in as **Chase** or **Robin**, who lead a new Audio team (Front of
House and Monitors) with no plans. **Tevinn** leads Lighting. Chase also leads just the Production
Graphics positions.

**Add someone:** on **My team**, type a name to give that person one of your positions, or a new
(made-up) name to create a demo person.

**Team paths:** training that several positions share, with its own card. Leads add one under
Training paths on **My team**, for the whole team or one group such as every Camera position. As
**Zoe**, open the draft **Camera Techniques** path and publish it: every camera operator gets it.

**Let the judges in:** on the sign-in page, "New here? Jump in" takes a name and a position. They're
signed in at once and show up on their lead's tracker, ready to be signed off. There's no real
Planning Center behind this, so these people are saved in the app's own database.

On **My cards**, swipe the top card or use the arrows to flick through the deck.

The longer walk-through is in [quickstart.md](specs/001-serve-ready/quickstart.md).

## How it works

One small web server (Express, TypeScript run directly by Node) that draws the pages itself.

| File | What it does |
|---|---|
| `src/app.ts` | Puts the app together: sign-in and the page routes |
| `src/routes/` | What each address does: `me`, `lead`, `lookup`, `builder`, `share` |
| `src/views/` | The pages and the card design |
| `src/rewards.ts` | The game: sign-off, XP, checkpoints, tiers, awards, sealed rewards, undo, check-in |
| `src/paths.ts` | Building, copying, sharing, assigning and reordering training paths |
| `src/view.ts` | Gathers what each screen shows, hiding what's still sealed |
| `src/directory.ts` | The Planning Center mock: people, teams, positions and leaders |
| `src/schema.ts`, `src/db.ts` | The database tables |
| `src/seed.ts` | The sample paths and progress |
| `public/` | Styles and the reward reveal |
| `pco-data/` | The invented church |
| `tests/` | Checks that run before every deploy, including the demo walk-through |

## Changing things

- **Words or layout:** `src/views/`. **Colours and card designs:** `public/styles.css`.
- **XP values, tier bonuses, awards, surprises:** the constants at the top of `src/rewards.ts`.
- **A new database field:** change `src/schema.ts`, then add a migration at the end of
  `src/migrations.ts`. Never edit an old one. Saved data is kept across restarts and updates.
- **Start the data over on your laptop:** stop the app and delete `.data/`.
- **Put it online:** commit, `git push`, then `./launchpad deploy` (or **Actions → Deploy → Run
  workflow**). It takes about 5 minutes.

**Use made-up data only:** your app's link is public, and demo sign-in has no passwords.

## Tests

`./launchpad test` runs the checks in `tests/`. Every deploy runs them first, and if one fails,
nothing goes online and your last version keeps running. Read the ✗ line: it says which check
failed. If you changed something on purpose, update that check to match.

## Stuck?

- Every `./launchpad` error says what went wrong (✗) and what to try next (→).
- `./launchpad status` shows your recent deploys. `./launchpad logs` shows what your live app
  printed.
- Wave a host over. Asking early is how this day is supposed to work. 🙂
- Using an AI coding tool? It reads `AGENTS.md`.
