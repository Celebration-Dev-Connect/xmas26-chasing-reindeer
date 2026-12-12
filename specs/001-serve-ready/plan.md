# Implementation Plan: Serve Ready

**Branch**: `001-serve-ready` (work is on `main` so far) | **Date**: 2026-12-12 |
**Spec**: [spec.md](spec.md)

## Summary

A phone-first web app where volunteers collect tiered position cards and leads sign off training
steps. Built on the Launchpad **Node starter**: one Express container serving server-rendered pages,
Postgres when deployed and PGlite locally. People, teams, positions and leaders come from the
Practice Planning Center running inside the same container.

## Technical Context

**Language/Version**: TypeScript on Node 24, run directly (no build step)

**Primary Dependencies**: Express 5, drizzle-orm, pg, PGlite (all already in the starter); no new
ones. Practice Planning Center added by its `init` command.

**Storage**: Postgres (`DATABASE_URL`) deployed, PGlite in `./.data` locally. Stores only training
data; people and teams are read from Planning Center.

**Testing**: Vitest (starter). Tests are optional; keep the health check, the PCO client test and a
few tests for the reward rules, because a failing test blocks deploy.

**Target Platform**: Linux container on the Launchpad; used in phone and laptop browsers

**Project Type**: Web application, single project

**Performance Goals**: Pages feel instant for a demo; stay under the practice API's limit of 100
requests per 20 seconds by caching

**Constraints**: One container on `$PORT` 8080, `/` returns 200; invented data only; public URL

**Scale/Scope**: About 220 invented people, 12 teams, 33 positions; about 7 screens

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Fun First | Pass | Card art, sealed-reward reveal and shiny extras are first-class work |
| II. Demo Over Durability | Pass | Email-only sign-in, seeded demo data, no migrations |
| III. Keep It Simple | Pass | Starter stack only; no front-end framework, no background jobs |
| IV. A Few Hard Lines | Pass | Practice PCO only; no secrets; logs carry no names or emails |
| Platform Constraints | Pass | Starter Dockerfile; deploy only via `./launchpad deploy` |

Re-checked after design: still passes, with nothing to justify.

## Project Structure

### Documentation

```text
specs/001-serve-ready/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/http.md
└── tasks.md            # next: /speckit-tasks
```

### Source Code (repository root, after `./launchpad init node` and PCO `init`)

```text
src/
├── server.ts, app.ts        # start-up, route wiring
├── auth.ts                  # sign-in cookie, requireUser, requireLeaderOf
├── demo.ts                  # ids of the demo people, teams and positions
├── db.ts, schema.ts         # tables (replaces the guestbook)
├── pco.ts                   # from PCO init, plus directory.ts for cached lookups
├── directory.ts             # people, teams, positions, leaders
├── rewards.ts               # sign-off, XP, tiers, awards, sealed rewards, check-in
├── paths.ts                 # build, copy, share and reorder paths
├── seed.ts                  # demo paths and progress
├── routes/                  # me.ts, lead.ts, lookup.ts, share.ts, builder.ts
└── views/                   # layout.ts and one render file per screen
public/                      # styles.css (card tiers, animations), reveal.js
pco-data/                    # invented church, with positions and leaders added
tests/                       # app, pco, rewards
```

Reward logic and seeding take the directory as a parameter, so tests can pass a stand-in without
Planning Center running. The server starts listening before it seeds.

**Structure Decision**: Keep the starter's flat single project. The `Dockerfile` needs one added
line, `COPY public ./public`.

## Build Order

1. **Set up**: commit, `./launchpad init node`, restore the pitch into the new README, PCO `init`,
   deploy the untouched starter once to prove the pipeline.
2. **Foundation**: tables, directory lookups, sign-in, added PCO records, reward rules and awards,
   seed data.
3. **P1 (first demo)**: card collection, sealed rewards, extras and sharing, lead sign-off and
   assignment, awards, lookup, weekly check-in. Paths come from seed data.
4. **P2**: the path builder and per-volunteer reorder.
5. **P3 and polish**: refreshers and final polish.

Sign-off logic is part of step 2, because the seed data and reward opening depend on it.

Deploy after each numbered step so there is always something to demo. The full SC-005 demo also
needs step 4, for building a path.

## Risks

- `./launchpad init` overwrites `README.md` and `.gitignore` and commits everything in the folder.
  Commit first, then put the pitch back under "Our pitch".
- The PCO test and Docker build fetch from GitHub; a network outage blocks deploy.
- The scope is large for a hackathon. Stop after step 3 if time runs short; the seed data still
  makes a demo of cards, sign-off, check-in and lookup.

## Complexity Tracking

No violations.
