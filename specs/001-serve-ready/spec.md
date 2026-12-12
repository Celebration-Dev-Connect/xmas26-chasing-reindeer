# Feature Specification: Serve Ready

**Feature Branch**: `001-serve-ready`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "Serve Ready. Volunteer training lives in a different spreadsheet for
every serving team. Teams can't reuse each other's training, and a leader on a Sunday morning can't
tell what a volunteer is trained to do. Users are Team Leads on every serving team and new and
existing volunteers. Training paths a team builds once and reuses; leads sign off steps as they
happen; any leader can look a volunteer up; training that expires needs a refresher. Planning Center
stays the source of people and teams; this only tracks training. People log into their own account to
view their training. The whole thing should be fun and gamified: experience points, badges, awards,
checkpoints, level up (no leaderboard), maybe a weekly serving check-in. Leaders develop plans,
assigned to categories with pre-configured reward tiers so teams stay balanced. Track training by
team, position, and the planned steps within that position."

## Clarifications

### Session 2026-12-12

- Q: What kind of game should Serve Ready feel like to a volunteer? → A: Collectible cards. Each
  position earns a card that upgrades through tiers as the volunteer advances.
- Q: When a lead signs off a step, how should the volunteer get their reward? → A: Rewards are XP
  and in-app achievements only, nothing physical. They wait sealed until the volunteer opens them.
- Q: Should opening a sealed reward ever include a surprise? → A: Cosmetic only. XP is fixed, but a
  reward can also hold a random extra such as a shiny card style, sticker or encouraging note.
- Q: Can volunteers see each other's card collections? → A: Private by default, but a volunteer can
  choose to share publicly.
- Q: Should the weekly serving check-in be part of the first demo? → A: Yes. One tap a week gives a
  little XP and a sealed reward, with a chance of a cosmetic extra.
- Q: How should XP stay balanced when one team's path has many more steps than another's? → A: No
  balancing by path length. More steps mean more XP, because some teams require more work.
- Q: When a leader reuses another team's step and the original is later edited, what happens? → A:
  The leader chooses when adding it. "Use shared" stays linked and counts once everywhere; "make a
  copy" is theirs to change and is completed separately.
- Q: Do volunteers have to complete steps in order? → A: No, list order is only recommended. A
  leader may reorder or postpone steps for a particular volunteer, but every step must eventually be
  completed; nothing is waived.
- Q: How should a volunteer get a training path? → A: Automatic start. Anyone in a position gets its
  bronze path, and a leader assigns silver and gold.
- Q: How many card tiers are there? → A: Five: Bronze, Silver, Gold, Emerald, Diamond. A volunteer
  should be able to brag with a title such as "Diamond Camera 3 Operator".
- Q: Must a volunteer finish lower tiers before earning a higher one? → A: Yes. A tier is awarded only
  when every tier below it is complete; higher-tier steps can still be signed off early.
- Q: What happens to a card when a required refresher expires? → A: The tier and title are kept, and
  the card looks faded with a "refresh me" mark until renewed.
- Q: Should a publicly shared card also look faded when its training has expired? → A: No. The public
  card always looks normal.

## User Scenarios & Testing *(mandatory)*

Training is organized as **Team → Position → Training Path (by tier) → Steps**, with tiers Bronze → Silver → Gold →
Emerald → Diamond.

### User Story 1 - See my training journey (Priority: P1)

A volunteer signs in and sees their card collection: one card per position they are training for,
with its tier (Bronze to Diamond) or marked "In training" before the first tier, progress toward
the next tier, the next step, and their XP, level and awards.

**Why this priority**: It is the heart of the product and the first thing that makes it feel like a
game instead of a spreadsheet.

**Independent Test**: With sample paths and progress loaded, sign in as a volunteer and confirm the
cards, next step, completed steps, XP, level and awards are visible.

**Acceptance Scenarios**:

1. **Given** a sealed reward with a cosmetic extra, **When** the volunteer opens it, **Then** the
   extra is kept in their collection, where they can see it and use a collected frame on a card, and
   their XP matches the step's preset amount.
2. **Given** a volunteer with 3 of 8 steps signed off, **When** they sign in, **Then** they see the
   3 completed steps, the next step highlighted, and their progress toward the next tier and XP level.
3. **Given** a new volunteer with no path yet, **When** they sign in, **Then** they see their teams
   from Planning Center and a friendly message that no training is available yet. Once their position has a published bronze path,
   it appears without any leader action.
4. **Given** a signed-in volunteer, **When** they browse the app, **Then** they cannot sign off steps
   and cannot see other people's training.
5. **Given** a card the volunteer has shared, **When** someone opens its link without signing in,
   **Then** they see the card only; after sharing is turned off the link shows nothing.

---

### User Story 2 - Sign off a step on the spot (Priority: P1)

A Team Lead finds a volunteer on their team and signs off a step as it happens, from their phone.
The volunteer gets a sealed reward to open; opening it reveals the XP and any checkpoint, card or
level-up with a celebration.

**Why this priority**: Without sign-off nothing is tracked and no rewards are earned.

**Independent Test**: As a lead, sign off one step; confirm the volunteer's progress and XP update
and the record shows who signed it off and when.

**Acceptance Scenarios**:

1. **Given** an open step, **When** the lead signs it off, **Then** it shows as complete with the
   lead's name and date, and a sealed reward holding the step's preset XP waits for the volunteer.
2. **Given** the last step of a path, **When** it is signed off, **Then** the volunteer receives the
   position's card at that tier inside their sealed reward and sees it revealed on opening.
3. **Given** a step signed off by mistake, **When** the lead undoes it, **Then** the step reopens and
   any XP, cards and awards that depended on it are removed.

---

### User Story 3 - "What can they do?" lookup (Priority: P1)

On a Sunday morning any leader searches a person by name and sees which positions they are trained
for, which are in progress, and which have expired.

**Why this priority**: It answers one of the two problems that motivated the project.

**Independent Test**: Search a volunteer on another team and confirm their status per position is
readable at a glance.

**Acceptance Scenarios**:

1. **Given** a leader of any team, **When** they search part of a volunteer's name, **Then** they see
   each position marked Ready, In Progress or Needs Refresher, with the tier reached.
2. **Given** a leader viewing another team's volunteer, **When** they open a path, **Then** they can
   read it but cannot sign off its steps.

---

### User Story 4 - Build and reuse training paths (Priority: P2)

A Team Lead builds a path for a position: ordered steps, each with a reward category, with some
steps marked as checkpoints. Steps and paths can be reused from other teams.

**Why this priority**: It ends the separate spreadsheets. Sample paths let the demo work before this
is built, so it follows P1.

**Independent Test**: Create a 5-step path for a position, reuse one step from another team, publish it,
assign a volunteer and confirm the card appears for them.

**Acceptance Scenarios**:

1. **Given** a lead of the team, **When** they add steps and pick a category for each, **Then** XP is
   set automatically from the category and cannot be typed by hand.
2. **Given** another team's path, **When** a lead copies it, **Then** they get their own editable
   version, choosing for its steps whether to use them shared or copy them, and the original path is
   unchanged.
3. **Given** a shared step such as yearly safety that a volunteer already completed, **When** it
   appears in another path, **Then** it already shows as complete and XP is not awarded twice.
4. **Given** a path, **When** it is a bronze path, or a lead assigns a higher-tier path to
   a volunteer, **Then** it appears in that volunteer's collection.
5. **Given** a path that is still a draft, **When** a volunteer opens their page, **Then** they do not
   see it and nothing is awarded from it.

---

### User Story 5 - Refreshers (Priority: P3)

Some steps expire after a set period. Volunteers and leads see what is expiring soon or expired.

**Why this priority**: Useful for safety training, but the demo works without it.

**Independent Test**: Load a completion older than its validity period and confirm the position shows
Needs Refresher.

**Acceptance Scenarios**:

1. **Given** a yearly step completed 13 months ago, **When** anyone permitted views it, **Then** it
   shows as expired, the affected positions show Needs Refresher and their cards look faded with a
   "refresh me" mark.
2. **Given** an expiring or expired step, **When** a lead signs it off again, **Then** the position returns to
   Ready and a smaller refresher reward is granted.

---

### User Story 6 - Serve one, sit one (Priority: P1)

Each week a volunteer says they served, sat in a service, or both. Either keeps their streak going,
and a month with both earns a snowflake. The church wants people in services, not serving every Sunday.
(Changed after the first build, which counted serving only.)

**Why this priority**: It gives volunteers a reason to return, without rewarding burnout.

**Independent Test**: Check in as served and as in a service in one month and get its snowflake.

**Acceptance Scenarios**:

1. **Given** no such check-in this week, **When** the volunteer taps either one, **Then** they get a sealed
   reward with preset XP and possibly a cosmetic extra.
2. **Given** that check-in already this week, **When** they try again, **Then** no more XP is given.
3. **Given** a streak, **When** one week has no check-in, **Then** the streak survives; two in a row end it.
4. **Given** one served and one service in a month, **Then** that month's snowflake is theirs for good.
5. Leads see nothing about who sat in a service.

---

### Edge Cases

- A lead edits a path that people are partway through: existing sign-offs are kept, new steps show as
  open, and cards already earned are not taken away.
- A volunteer leaves a team in Planning Center: their training history and earned cards stay visible.
- A person serves on several teams: XP and level are combined, progress is shown per position.
- A lead is also a volunteer: they can view their own training but cannot sign off their own steps.
- Planning Center is unavailable: previously loaded people and teams remain usable.
- A step is postponed for one volunteer: it stays open and the path is unfinished until it is done.
- Every Gold step is done but a Silver step is open: the card stays at Bronze until Silver is done,
  then upgrades through Silver to Gold.
- A tier is added below or a step is added to a tier already earned: earned cards are kept, and
  higher tiers are not blocked by it.
- A sign-off is undone before its reward is opened: the sealed reward disappears.
- Several rewards are waiting: the volunteer can open them one after another.
- A refresher restores Ready status without removing earlier cards or XP.

## Requirements *(mandatory)*

### Functional Requirements

**People and access**

- **FR-001**: System MUST take people, teams, positions and team leadership from Planning Center and
  MUST NOT let users create or edit them.
- **FR-002**: Each person MUST be able to sign in to their own account and see their own training.
- **FR-003**: Volunteers MUST only see their own training, apart from cards others choose to share.
- **FR-023**: Cards MUST be private by default. A volunteer MUST be able to share a card through a
  public link that needs no sign-in, and to turn sharing off again. A shared card shows only first
  name, position, team, tier and card style; never XP, steps or status.
- **FR-004**: Leaders of any team MUST be able to search any person by name and view their training.
- **FR-005**: Only leaders of a path's team MUST be able to edit, assign and sign off that path.
- **FR-006**: Leaders MUST NOT be able to sign off their own steps.

**Training paths**

- **FR-007**: Team leaders MUST be able to create paths for a position, with a tier (Bronze, Silver, Gold,
  Emerald or Diamond) and an ordered list of steps, some marked as checkpoints.
- **FR-008**: Leaders MUST be able to copy any team's path. When adding another team's step, a leader
  MUST choose "use shared" (linked; edits appear in every path, and only the owning team's leaders
  can edit) or "make a copy" (independent and editable).
- **FR-009**: Completion of a shared step MUST count in every path that contains it. Completion of an
  original MUST NOT count for its copies.
- **FR-010**: Each step MUST have a title, a reward category, and optionally instructions and a
  validity period.
- **FR-011**: Everyone holding a position MUST automatically receive its bronze path, including when a
  bronze path is published after they joined. Leaders MUST assign Silver, Gold, Emerald and Diamond paths
  to volunteers on their team.

**Sign-off and status**

- **FR-024**: Steps MUST be completable in any order; the path's order is a recommendation and
  drives the suggested next step.
- **FR-025**: The team's leaders MUST be able to reorder a path for one volunteer, including moving a
  step to later, without changing the path for anyone else. Steps cannot be waived: a path is
  finished, and its card earned, only when every step is completed.
- **FR-026**: Each card MUST show a title made of its tier and position, such as "Diamond Camera 3
  Operator", including on shared cards. Before a position's first tier is earned and opened, it
  MUST show a plain "In training" card with no tier, which cannot be shared.
- **FR-027**: A tier MUST be awarded only when its own path and every lower-tier path defined for that
  position are complete. Higher-tier steps MAY be assigned and signed off early; the tier is awarded
  as soon as the lower ones are finished. Silver and higher MUST also be assigned: completing their
  steps without an assignment awards nothing until a leader assigns the tier. An expired step MUST NOT
  count toward a tier or checkpoint not yet reached until it is renewed. A tier already earned counts
  as complete when checking higher tiers, even if a step was since added to it or has expired.
- **FR-028**: When any step behind a card has expired, the volunteer's card MUST keep its tier and
  title and appear faded with a "refresh me" mark until the step is signed off again. The publicly shared card
  MUST NOT show this and always looks normal.
- **FR-029**: A checkpoint is reached when its step and every step before it, in that volunteer's
  order, are complete. Reaching it is celebrated once and earns no extra XP.
- **FR-030**: Sign-off MUST be made through one of the volunteer's paths. A completion MUST be undoable
  only by leaders of the team that signed it off or of the step's owning team. Undoing a shared step
  removes whatever depended on it on every team's paths.
- **FR-031**: A new or copied path MUST be a draft, visible only to its team's leaders, until a leader
  publishes it. Publishing needs at least one step. A draft or a path with no steps MUST NOT award
  anything.
- **FR-012**: Leaders MUST be able to sign off and undo a step, with who and when recorded.
- **FR-013**: System MUST show each person's position status as Ready, In Progress or Needs
  Refresher, with the highest tier reached.
- **FR-014**: System MUST flag steps expiring within 30 days and steps already expired, and
  leaders MUST be able to renew either.

**Rewards**

- **FR-015**: XP MUST come only from preset reward categories, so equal work earns equal XP on every
  team. Starting categories: Orientation (10), Shadowing (20), Skill (30), Safety (30), Milestone (50).
  A path has no minimum or maximum number of steps and no XP cap, so a longer path is worth more
  XP in total.
- **FR-016**: Finishing a path MUST grant a preset XP bonus and the position's card at
  that path's tier; a higher tier upgrades the same card.
- **FR-017**: People MUST level up at preset XP totals and see their progress to the next level.
- **FR-018**: System MUST grant preset awards for milestones such as first step, first card, earning a
  card on two teams and a 4-week check-in streak (one week off allowed).
- **FR-019**: System MUST hold new XP, cards and awards as sealed rewards until the volunteer opens
  them, then celebrate level-ups, checkpoints, new cards and card upgrades visibly. Sign-off status
  and any tier it completes are visible to leaders immediately, whether or not the reward has been
  opened. A sealed card MUST NOT appear in the volunteer's collection or on a public link.
- **FR-020**: System MUST NOT show leaderboards or any ranking that compares people.
- **FR-021**: Volunteers MUST be able to check in as served and as in a service, each at most once per week,
  each earning a sealed reward with 5 XP and possibly a cosmetic extra. Two weeks in a row with neither
  end the streak; a single one does not. A month with both earns a snowflake. Nothing earned is removed.
- **FR-022**: A sealed reward MAY also hold a random cosmetic extra (shiny card style, sticker or
  encouraging note). Extras MUST NOT change XP, card tier or position status. Volunteers MUST be
  able to see the extras they have collected and put a collected frame on a card.

### Key Entities

- **Person**: Someone from Planning Center; belongs to teams and may lead some of them.
- **Team**: A serving team from Planning Center.
- **Position**: A role within a team, such as Sound Booth.
- **Training Path**: An ordered set of steps for one position, at one of five tiers.
- **Step**: One item to learn or do; has a reward category, may be a checkpoint, may expire, is owned by
  one team, and may be shared between paths.
- **Assignment**: A path given to a person.
- **Sign-off**: A record that a person completed a step, who confirmed it and when.
- **Reward Category**: A preset kind of step with a fixed XP value.
- **Card**: A person's collectible for one position; titled by tier (Bronze, Silver, Gold, Emerald or Diamond) and position.
- **Award**: Recognition for reaching a milestone.
- **Sealed Reward**: Earned XP, cards and awards waiting for the volunteer to open them.
- **Cosmetic Extra**: A random collectible with no effect on XP or status.
- **Check-in**: A person's week: served, sat in a service, or both.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A leader can find out what a volunteer is trained to do in under 15 seconds.
- **SC-002**: A lead can sign off a step on a phone in under 20 seconds.
- **SC-003**: A lead can build a 5-step path in under 5 minutes, faster still by copying one.
- **SC-004**: A volunteer can tell what their next step is within 5 seconds of signing in.
- **SC-005**: A demo can show build, assign, sign off, level up and lookup end to end in under
  3 minutes.
- **SC-006**: In a try-out, at least 4 of 5 people say it is more fun than a spreadsheet.

## Assumptions

- This is a hackathon prototype; the project constitution applies.
- All people and teams are invented data from the Practice Planning Center. No real church data.
- Sign-in only needs to be convincing for a demo (for example, choosing or entering an invented
  person's email); real account security is out of scope.
- "Leader" means anyone marked as a team leader in Planning Center data.
- Used mostly on phones, and also on laptops.
- Reward categories, XP values, levels and awards are fixed presets; editing them in the app is out
  of scope.
- "Tier" is a card's rank (Bronze to Diamond); "level" is a person's XP level.
- A position has at most five tiers and need not define all of them; each is a separate path. Lower
  tiers gate the award of higher ones, not sign-off.
- All rewards are in-app; there are no physical prizes.
- Notifications (email, text, push), scheduling, attendance and writing back to Planning Center are
  out of scope.
