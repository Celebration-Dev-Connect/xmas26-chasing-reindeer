# Data Model: Serve Ready

## Read from Planning Center (not stored)

- **Person**: id, first name, last name, email
- **Team**: id, name, member ids, leader ids
- **Position**: id, name, team id

## Stored

Ids marked `pco` are Planning Center ids.

| Table | Fields | Rules |
|---|---|---|
| `paths` | id, position_id (pco), team_id (pco), tier 1–5, published_at?, archived | One live path per position and tier; a draft until `published_at` is set |
| `steps` | id, owner_team_id (pco), title, category, instructions, valid_months?, archived | Only the owning team's leaders edit |
| `path_steps` | path_id, step_id, position, checkpoint | A step linked to several paths is "shared"; a copy is a new step |
| `assignments` | person_id (pco), path_id, assigned_by | Tiers 2–5 only; bronze is implicit |
| `step_order` | person_id, path_id, step_id, position | Per-person reorder; missing rows use the path order |
| `completions` | person_id, step_id, signed_by, signed_team_id (pco), signed_at | Unique per person and step; a refresher updates signer, team and date |
| `cards` | person_id, position_id, tier, awarded_at, reward_id | One row per tier earned; the card shown is the highest |
| `checkpoints` | person_id, path_id, step_id, reward_id | Unique per person, path and step |
| `card_settings` | person_id, position_id, share_token?, frame? | A token means shared; `frame` must be one the person has collected |
| `xp_events` | person_id, amount, source_key, reward_id | Unique `source_key` stops double awards |
| `rewards` | id, person_id, created_at, opened_at?, extra? | Sealed until `opened_at` is set |
| `awards` | person_id, kind, reward_id | Unique per person and kind |
| `team_paths` | id, team_id, name, family | A path for a team (family null) or its numbered positions, such as every Camera. Its paths and cards use `t<id>` as the position id |
| `added_positions` | person_id, position_id, added_by | A position a lead gave someone on **My team** |
| `checkins` | person_id, week, served, attended | One row per person and week. Streaks and monthly snowflakes are worked out from it (`src/rhythm.ts`) |

## Rules

**Sign-off** (through one of the person's paths, by a leader of that path's team, never on
themselves): record the completion and add XP, then evaluate checkpoints, tiers and awards, and put
everything new into one sealed reward. Signing a step that is already done and not expiring or
expired changes nothing. A sign-off evaluates as of its own date, so backdated sample data still earns
what it earned then; every other evaluation uses today.

**Publishing**: needs at least one step, and is one-way. Drafts are visible only to the team's leaders
and are treated as missing everywhere else.

**Evaluation** also runs after an assignment, a reorder or a path edit, and when the volunteer opens
`/me`, so a path made of already-finished shared steps still pays out. It never awards twice.

**Checkpoints**: reached when the checkpoint step and every step before it, in the person's order, are
done and not expired.

**Tier evaluation**: walk the position's published paths from tier 1 up. A tier already earned counts
as complete, even if a step was added since or has expired. Otherwise award it when the person has it
(bronze, or assigned), it has at least one step, and every step is done and not expired; stop at the
first tier that does not qualify. An unassigned higher tier is never awarded. Missing tiers are
skipped. Earned tiers are never removed by later path edits or by expiry.

**Undo** (by a leader of `signed_team_id` or of the step's owning team): delete the completion, its
XP, the checkpoints that needed it, and on every path the card tiers that used that step plus all
higher tiers of those positions, with their bonuses. Recheck awards. Delete rewards left with no XP,
checkpoint, card or award.

**Step status**: open → done → expiring (within 30 days) → expired. Computed from `signed_at` and
`valid_months`.

**Position status**: *Needs Refresher* if any step behind an earned card has expired; otherwise
*Ready* if it has a card; otherwise *In Progress*.

**Public card**: first name, position, team, tier, frame. Never faded.

**In training**: a position with no opened tier shows a plain card with no tier. It cannot be shared.

**Sealed**: the volunteer sees XP, checkpoints, cards, awards and extras only from opened rewards,
and a public link shows only an opened card. Leaders see step status and tier immediately. XP level
comes from opened XP.

**Volunteer's paths**: published bronze paths for each position held, plus assignments. The collection also includes
every position with an earned card, even after the person leaves the team.

**Collected extras**: the frames, stickers and notes from opened rewards.
