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

- **Decision**: Read from the Practice Planning Center, cache in memory for 5 minutes, and keep
  using the old copy if a refresh fails:
  - teams and members: `/services/v2/teams`, `/services/v2/teams/{id}/people`
  - positions: `/services/v2/teams/{id}/team_positions`
  - leaders: `/services/v2/teams/{id}/team_leaders`
  - one person's positions:
    `/services/v2/people/{id}/person_team_position_assignments?include=team_position.team`
  - sign-in and search: `/people/v2/people` with `where[emails][address]` or `where[search_name]`
- **Gap**: The invented church has no `TeamLeader` or `PersonTeamPositionAssignment` records, and
  no "Camera 3 Operator" position. Add them in `pco-data/services/` and run the PCO `check`.
- **Note**: `/services/v2/teams/{id}/person_team_position_assignments` returned nothing for a test
  record, so positions are read per person.
- **Errors**: PCO error messages keep the status and path only, without the query or response body,
  so searched names and emails never reach the logs.
- **Alternatives**: Infer positions from scheduled volunteers (only covers scheduled people).

## Database changes
- **Decision**: A `SCHEMA_VERSION` number; when it changes, drop and recreate the app's tables and
  reseed.
- **Rationale**: `CREATE TABLE IF NOT EXISTS` never adds columns, and resetting a deployed database
  otherwise needs a host. All data is invented.
- **Alternatives**: Migrations (more work than a prototype needs).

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
