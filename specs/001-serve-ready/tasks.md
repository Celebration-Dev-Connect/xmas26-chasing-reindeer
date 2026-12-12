# Tasks: Serve Ready

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/http.md](contracts/http.md), [quickstart.md](quickstart.md)

**Tests**: Optional per the constitution. Only the reward rules get new tests, because they are easy
to get wrong and deploys run the tests.

**Format**: `[ID] [P?] [Story?] Description`. [P] means it can run alongside other [P] tasks in the
same phase.

**Code rules**: TypeScript run directly by Node 24, so no enums, TSX or parameter properties, and
imports end in `.ts`. Escape all text put into HTML. Never log names or emails. From T012 on, the app
makes no outbound requests.

## Phase 1: Setup

- [X] T001 Initialize the Node starter and restore the pitch in `README.md`:
  1. Commit everything first with `git add -A && git commit`, because `./launchpad init` commits
     the whole folder and overwrites `README.md` and `.gitignore`.
  2. Run `./launchpad init node`. It copies the starter, removes `starters/` and commits.
  3. Read the old README with `git show HEAD~1:README.md`.
  4. In the new `README.md`: change the title `# Our project` to `# Serve Ready`; under
     `## Our pitch` replace the placeholder line with the old README's text from the tagline down to
     "Full details: feature spec" (its `##` headings become `###`). Keep the starter's guide below,
     and leave out the old "Hackathon team repo" section.
  5. Check `.gitignore` still ignores `node_modules/`, `.data/` and `.env`.
  6. Run `npm install` and `./launchpad test`, commit as `docs: restore Serve Ready pitch`, and push.
- [X] T002 Run `npx -y github:Celebration-Dev-Connect/pco-practice-api init` (adds `pco-data/`,
  `PCO.md`, `src/pco.ts`, `tests/pco.test.ts`, `.env.example` and two `Dockerfile` lines), then
  `./launchpad test`, commit and push
- [X] T003 Run `./launchpad deploy` with the otherwise untouched starter and confirm the printed URL
  returns 200

## Phase 2: Foundation (blocks all stories)

- [X] T004 [P] Add invented records in `pco-data/services/`: `TeamLeader.json` (at least one leader
  per team, two different leads for Film and Production);
  `PersonTeamPositionAssignment.json` (every member in each team's `people` gets one of that team's
  positions, matching `PlanPerson.json` where possible); add position "Camera 3 Operator" to the Film
  team in `TeamPosition.json`. The demo volunteer belongs to Film (Camera 3 Operator) and Production
  (Audio). Make sure leads and demo volunteers have an email in
  `pco-data/people/Email.json`. Pass `pco-practice-api check`
- [X] T005 [P] Replace the guestbook tables in `src/schema.ts` and `src/db.ts` with those in
  data-model.md: `paths` (tier 1–5, one live path per position and tier; `published_at` null means draft), `steps` (category one of
  orientation, shadowing, skill, safety, milestone; optional `valid_months`; `archived`),
  `path_steps` (`position`, `checkpoint`), `assignments` (tiers 2–5 only), `step_order`,
  `completions` (unique person and step; `signed_by`, `signed_team_id`, `signed_at`), `cards` (unique
  person, position, tier; `reward_id`), `checkpoints` (unique person, path, step; `reward_id`),
  `card_settings` (`share_token`, `frame`), `xp_events` (unique `source_key`, `reward_id`), `rewards`
  (`opened_at` null means sealed, optional `extra`), `awards` (unique person and kind; `reward_id`),
  `checkins` (unique person and week). Add `SCHEMA_VERSION`; when it changes, drop and recreate these
  tables. Delete `src/entries.ts` and `tests/entries.test.ts`
- [X] T006 [P] Build `src/directory.ts` on `src/pco.ts`: teams, members, positions, leaders, search
  people by name (`where[search_name]`), find by email (`where[emails][address]`), and one person's
  positions (`/services/v2/people/{id}/person_team_position_assignments?include=team_position.team`).
  Export a `Directory` type and `createDirectory()`, so other code takes it as a parameter and tests
  can pass a stand-in. Follow `links.next` when paging. Cache for 5 minutes and keep using the old copy if a refresh
  fails. Change the error in `src/pco.ts` to include only the status and the path without its query,
  and no response body
- [X] T007 [P] Create `src/views/layout.ts` (HTML page shell, `escapeHtml`, phone-first) and
  `public/styles.css`; serve `public/` from `src/app.ts`, add `COPY public ./public` to
  `Dockerfile`, and remove the guestbook page and `src/theme.ts`
- [X] T008 Add sign-in in `src/app.ts` (`createApp(db, directory)`): `GET/POST /sign-in` (email, or pick a demo person),
  `POST /sign-out`, a cookie holding the person id, and helpers `requireUser` and
  `requireLeaderOf(teamId)` (403). `GET /` must return 200 without touching the database or PCO;
  update `tests/app.test.ts` to match
- [X] T009 Add `stepStatus`, `evaluate`, `signOff` and `openReward` in `src/rewards.ts`, following the
  rules in data-model.md and taking the directory as a parameter. `stepStatus` returns open, done, expiring (within 30 days) or expired from
  `signed_at` and `valid_months`. `signOff` takes a path, records the completion with the signing
  team, adds XP by category (10, 20, 30, 30, 50), rejects signing off yourself and a step not in one
  of the person's paths, and accepts a past `signedAt` for seeding. `evaluate` takes an as-of date
  (`signOff` passes `signedAt`, others pass now), reaches checkpoints (that step and all earlier ones
  in the person's order, not expired), then walks published tiers from 1 upward: a tier already earned
  counts as complete; otherwise award it only when the person has it and it has at least one step, all
  done and not expired; stop at the first that fails and skip missing tiers; bonus 50, 75, 100, 150,
  200. Put everything new, with a 1 in 4 cosmetic extra, in one sealed reward. `openReward` opens only
  the person's own reward
- [X] T010 Add awards in `src/rewards.ts`, run by `signOff` and `evaluate`: First Step, First Card,
  Two Teams (a card on two teams), Four-Week Streak; each only once
- [X] T011 Create `src/seed.ts`. `src/server.ts` runs it after it starts listening, when the tables
  are empty, in one transaction so a failed run retries next start; log failures without names. Using
  `signOff` and `openReward`, create published paths: all five tiers for Camera 3 Operator with
  checkpoints, bronze paths for Production Audio and one Celebration Kids position, and one "Yearly
  safety" step (`valid_months` 12) linked into several paths. The demo volunteer is one unshared step
  short of Camera 3 Bronze and has finished Audio Bronze: open every reward except the one holding the
  Audio card. A second volunteer finished a Bronze path that includes Yearly safety, with all
  completions dated 13 months ago, and every reward opened

**Checkpoint**: the app starts, a demo person can sign in, and sample paths and rewards exist.

## Phase 3: Cut the Planning Center connection (do first)

**Goal**: Planning Center is mocked inside the app, so it cannot contact any Planning Center, real or
practice.

**Independent test**: With nothing else running, `./launchpad dev` loads the sample data and the demo
people can sign in.

- [X] T012 Replace the Planning Center client with an in-app mock behind the existing `Directory` type
  in `src/directory.ts`:
  1. `createDirectory()` answers from the invented records in `pco-data/`, read once from disk with
     paths resolved from the module: `people/Person.json`, `people/Email.json`, `services/Team.json`
     (member ids in `relationships.people`), `services/TeamPosition.json`, `services/TeamLeader.json`
     and `services/PersonTeamPositionAssignment.json`. Relationships hold plain id strings. `search`
     is a case-insensitive part-of-name match, ordered by last name, at most 100, and an empty term
     finds nobody. `findByEmail` is an exact, case-insensitive match. Remove `makeCache` and the
     paging code.
  2. Delete `src/pco.ts`, `tests/pco.test.ts` and `.env.example`.
  3. In `Dockerfile`, remove the `COPY --from=.../pco-practice-api` line and `COPY pco-data /pco/data`,
     add `COPY pco-data ./pco-data`, and set `CMD ["node", "src/server.ts"]`.
  4. Add `tests/directory.test.ts`, using the real `pco-data/`: the four demo people and their
     positions, the Film and Production leaders, an email lookup, and `seedIfEmpty` on a memory
     database (so broken data still blocks a deploy). Also check that no file under `src/` contains
     `fetch(`, `planningcenter` or `PCO_`.
  5. Remove wording about a server that might be down from `src/server.ts` and `src/app.ts`, and
     update the task numbers in their comments and in `src/rewards.ts` (`/me` is T014, renewal T030).
  6. Say that the data is now read from files, with no practice server, in `PCO.md` (a note at the
     top), `README.md`, and `plan.md`, `research.md` and `quickstart.md` in this folder.
  7. Run `./launchpad test`, and check a `docker build` of the image starts and returns 200 on `/`.

**Checkpoint**: one process, no Planning Center connection. Deploy.

## Phase 4: US1 - See my training journey (P1) 🎯 MVP

**Goal**: A volunteer sees their cards and opens sealed rewards.

**Independent test**: Sign in as the demo volunteer; cards, next step, completed steps, XP, level and
awards show, a waiting reward opens once, and its card appears only after opening.

- [ ] T013 [US1] Add a person's view in `src/view.ts`: run `evaluate`, then use `personPaths` and
  `orderedSteps` from `src/rewards.ts`; the collection also includes every position with an earned
  card, even after leaving the team. Return steps done and next step, and only from opened rewards:
  card tier per position, checkpoints, awards, extras, XP (`openedXp`) and level (`levelFor`,
  `levelStart`)
- [ ] T014 [US1] Move `GET /me` out of `src/app.ts` and add `GET /me/positions/:positionId` in
  `src/routes/me.ts` and `src/views/me.ts`: the person's teams, card collection, progress to the next
  tier and XP level, awards, waiting rewards, steps by tier with instructions and checkpoints, a plain
  "In training" card for a position with no opened tier, and a friendly empty message when no path
  exists. 404 for a position that is not theirs
- [ ] T015 [P] [US1] Style the five tier cards (Bronze, Silver, Gold, Emerald, Diamond) with a title
  such as "Diamond Camera 3 Operator", a plain "In training" card, frames (Starlight, Snowfall, Holly)
  and a faded "refresh me" state in `public/styles.css`
- [ ] T016 [US1] Add `POST /me/rewards/:id/open` in `src/routes/me.ts`, returning `openReward`'s JSON
  `{xp, levelUp, checkpoints, cards, awards, extra}` (404 when it is not theirs), and a
  flip-and-confetti reveal in `public/reveal.js`; honour reduced motion
- [ ] T017 [US1] Show collected frames, stickers and notes in `src/views/me.ts`, and add
  `POST /me/cards/:positionId/frame` (`frame=` a collected frame or `none`, else 403) in
  `src/routes/me.ts`
- [ ] T018 [US1] Add sharing: `POST /me/cards/:positionId/share` (`on=true|false`) and public
  `GET /share/:token` in `src/routes/share.ts`, using a random token. The public card shows only first
  name, position, team, highest opened tier and frame, is never faded, and returns 404 when sharing is
  off. A position with no opened tier cannot be shared

## Phase 5: US2 - Sign off a step (P1) 🎯 MVP

**Goal**: A lead signs off on a phone and the volunteer gets a sealed reward.

**Independent test**: Sign off the demo volunteer's last Bronze step; they get a sealed reward with XP
and a Bronze card. Undo removes it.

- [ ] T019 [US2] Add `undo` in `src/rewards.ts`, allowed for leaders of `signed_team_id` or of the
  step's owning team: delete the completion and its XP, checkpoints that needed it, card tiers on any
  path that used that step plus all higher tiers of those positions and their bonuses, recheck awards,
  and delete rewards left empty. Turn off sharing for a position left with no opened card, and remove
  a frame from a card if it is no longer collected
- [ ] T020 [US2] Test in `tests/rewards.test.ts` what is not covered yet: a sealed card is hidden from
  the volunteer, and undo removes everything that depended on the step
- [ ] T021 [US2] Add `GET /lead`, `GET /lead/people/:personId/positions/:positionId` and
  `POST /lead/people/:personId/paths/:pathId/steps/:stepId/sign` and `/undo` in `src/routes/lead.ts`
  and `src/views/lead.ts`, with large tap targets. Only leaders of the path's team see and sign
  (`requireLeaderOf`); the owning team of a shared step may also post an undo. Turn `RuleError` into a
  400 with its message in `src/app.ts`, and link to `/lead` from `src/views/layout.ts` for leaders
- [ ] T022 [US2] Add `POST /lead/people/:personId/paths/:pathId/assign` (tiers 2–5, published paths
  only, leaders of the path's team, 400 unless the person holds the position) in `src/routes/lead.ts`
  with a button on the sign-off screen; run `evaluate` after it

## Phase 6: US3 - "What can they do?" lookup (P1) 🎯 MVP

**Goal**: Any leader reads anyone's readiness at a glance.

**Independent test**: As a lead of another team, search part of a name and see status and tier per
position with no sign-off buttons.

- [ ] T023 [US3] Add `positionStatus` in `src/view.ts`: Needs Refresher if a step behind an earned
  card expired, else Ready if it has a card, else In Progress. Count cards whether or not their reward
  is opened, including positions the person has left
- [ ] T024 [US3] Add `GET /lookup?q=` and `GET /lookup/:personId` in `src/routes/lookup.ts` and
  `src/views/lookup.ts`: status, highest tier, and read-only published steps with who signed and when.
  Leaders of any team only (add `requireAnyLeader` in `src/auth.ts`), linked from
  `src/views/layout.ts`

## Phase 7: US6 - Weekly serving check-in (P1) 🎯 MVP

**Goal**: A reason to come back each week.

**Independent test**: Check in twice in one week; only the first gives a reward.

- [ ] T025 [US6] Add `checkIn` in `src/rewards.ts`: once per Monday–Sunday week in America/Edmonton
  (`week` is the Monday as YYYY-MM-DD), 5 XP in a sealed reward with a possible extra, streak count
  from `longestStreak`'s rule, Four-Week Streak award; a missed week resets the streak and removes
  nothing
- [ ] T026 [US6] Add `POST /me/check-in` in `src/routes/me.ts` and a button with the streak in
  `src/views/me.ts`

**Checkpoint**: MVP is demoable. Deploy.

## Phase 8: US4 - Build and reuse paths (P2)

**Goal**: Leads build their own tiers and reuse other teams' work.

**Independent test**: Build a 5-step path, "use shared" one step from another team, assign it, and
see it in the volunteer's collection.

- [ ] T027 [US4] Create `src/paths.ts`: create a draft path per position and tier; publish it (needs a
  step, one-way); add, edit (title, category, instructions, `valid_months`), move, checkpoint and
  archive steps (never delete); only the owning team edits a step; XP comes from the category; "use
  shared" links the step, "make a copy" creates a new one; copy another team's path, as a draft,
  choosing use or copy per step
- [ ] T028 [US4] Add the builder routes `GET /lead/positions/:positionId/paths/:tier`,
  `POST /lead/paths/:pathId/publish`, `.../steps`, `.../steps/:stepId` and
  `POST /lead/positions/:positionId/copy-path` in `src/routes/builder.ts` and `src/views/builder.ts`
- [ ] T029 [US4] Add `POST /lead/people/:personId/paths/:pathId/order` (move up, down or last; never
  waives a step) in `src/routes/lead.ts`, using `step_order`; run `evaluate` after it

## Phase 9: US5 - Refreshers (P3)

**Goal**: Expiring training is visible and renewable.

**Independent test**: The 13-month-old completion shows Needs Refresher and a faded card; signing
again restores Ready and pays 10 XP.

- [ ] T030 [US5] In `src/rewards.ts`, let `signOff` renew an expiring or expired step: update signer,
  team and date, pay 10 XP once per renewal, and run `evaluate`
- [ ] T031 [US5] Show expiring and expired steps and the faded card in `src/views/me.ts`,
  `src/views/lead.ts` and `src/views/lookup.ts`, with a re-sign button on the lead and lookup screens
  for the team's leader

## Phase 10: Polish

- [ ] T032 Update the file table in `README.md` to match the real files
- [ ] T033 Run `./launchpad test`, walk through [quickstart.md](quickstart.md) on a phone, fix what
  breaks, then `./launchpad deploy`

## Dependencies and order

- Phases 1 and 2 are done.
- T012 goes first. It keeps the `Directory` type, so later tasks don't depend on how it answers.
- US1: T013 before T014; T016–T018 need T014.
- US2 needs T012 and is best after US1's screens. US3 needs T012. US6 needs US1.
- US4 needs US2. US5 needs US2 and US3.

## Working in parallel

- US1: T015 (styles) alongside T013–T014.
- After US1: one person each on US2, US3 and US6. They share `src/rewards.ts`, `src/view.ts` and
  `src/views/layout.ts`, so pull often.

## Strategy

1. T012, then deploy.
2. Phases 4–7 are the rest of the MVP (T013–T026): cards, sealed rewards, sign-off, assignment, lookup
   and weekly check-in on seeded paths. **Stop, try it, deploy.**
3. Add US4 and then US5 as time allows. The full SC-005 demo, which includes building a path, needs
   US4.
