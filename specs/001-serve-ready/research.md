# Research: Serve Ready

## Stack
- **Decision**: Launchpad Node starter, unchanged dependencies.
- **Rationale**: Requested; already deploys, tests and has a database.
- **Alternatives**: Python or bring-your-own starter; not wanted.

## Pages
- **Decision**: Server-rendered HTML from TypeScript template functions with an escaping helper,
  one stylesheet and a small script for the reveal. Forms post and redirect.
- **Rationale**: Node runs TypeScript directly, so there is no build step (and no TSX or enums).
- **Alternatives**: React/Vite (adds a build and a second stage); htmx (not needed).

## Planning Center data
Checked against a copy of the practice data on 2026-12-12.

- **Decision** (changed during the build): mock Planning Center inside the app. `src/directory.ts`
  reads the invented records in `pco-data/` and nothing calls any Planning Center, so there are no
  credentials, rate limits or second server. The `Directory` type is the seam for a real client later.
- **Sample team** (reworked after the build): `pco-data/` gives Production the positions Video
  Director, Camera 1–6 and Graphics 1–3, adds `TeamLeader` and `PersonTeamPositionAssignment`
  records (the invented church had none), and passes the PCO `check`.
- **Alternatives**: Run the Practice Planning Center beside the app and call it over HTTP (built
  first, then replaced); infer positions from scheduled volunteers (only covers scheduled people).

## Database changes
- **Decision** (changed after the build): a short list of migrations in `src/migrations.ts`, each run
  once and recorded in the database. Sample data is loaded the same way, once.
- **Rationale**: Plans created in the prototype must survive restarts and updates.
- **Alternatives**: Drop and recreate on a version number (the first design: it erased everything);
  drizzle-kit (another dependency and a build step for a handful of changes).

## Sign-in
- **Decision**: Enter or pick an invented email; a cookie holds the person id.
- **Rationale**: The spec only asks for demo-level sign-in. The cookie can be forged, which is
  acceptable only because all data is invented.

## Bronze paths
- **Decision**: Not stored as assignments. A person's paths are the bronze paths of positions they
  hold, plus assigned higher tiers.
- **Rationale**: New people and new bronze paths need no sync job.

## Reward numbers
- Step XP: Orientation 10, Shadowing 20, Skill 30, Safety 30, Milestone 50.
- Tier bonus: Bronze 50, Silver 75, Gold 100, Emerald 150, Diamond 200.
- Refresher 10, check-in 5.
- Level L starts at 25 × L × (L−1) XP: 0, 50, 150, 300, 500, 750…
- Cosmetic extra: 1 reward in 4; a card frame (Starlight, Snowfall, Holly), a sticker or an
  encouraging note.
- Awards: First Step, First Card, Two Teams (a card on two teams), Four-Week Streak.
- Check-in weeks run Monday to Sunday, America/Edmonton.

## Card art and celebration
- **Decision**: CSS only: a gradient per tier, a shimmer for shiny frames, a flip-and-confetti
  reveal, faded style for refresh. No sound.
- **Rationale**: No image files or libraries, and it works on phones.

## Removing steps or paths
- **Decision**: Archive, never delete. Sign-offs, XP and earned cards are kept.
