# Chasing Reindeer Constitution

A hackathon project for our church. We are whipping together a fun prototype, not a final product.

## Core Principles

### I. Fun First

Choices MUST favor what is enjoyable to build and delightful to use. When two approaches both
work, pick the more fun one. Polish belongs on the parts people will see in the demo.

Rationale: the point of the hackathon is to have a good time making something for our church.

### II. Demo Over Durability

A feature is done when it works in the demo. Production hardening, scaling, exhaustive error
handling and edge-case coverage are NOT required. Tests are optional. Security work beyond
Principle IV is NOT required. Hardcoded values, fake data and shortcuts are acceptable.

Rationale: time spent hardening a prototype is time not spent making it fun.

### III. Keep It Simple

Start with the smallest thing that shows the idea. Add a dependency, service or abstraction only
when it saves time now. Code written for imagined future needs MUST be left out.

Rationale: a small app is easier for the whole team to change in a hurry.

### IV. A Few Hard Lines

Speed never overrides these:

- Real Planning Center credentials or real church data MUST NOT be asked for, pasted or used.
  PCO data comes from the Practice Planning Center with invented people.
- Secrets and personal data MUST NOT be committed or written to logs.

Rationale: these protect real people in our church, and breaking them cannot easily be undone.

## Platform Constraints

These come from the Launchpad and are detailed in `AGENTS.md`:

- The app MUST be one container built from the root `Dockerfile`, serving HTTP on `$PORT` (8080),
  with `/` returning 200.
- Deploys MUST go through `./launchpad deploy` or the **Run workflow** button. The deploy workflow
  MUST NOT gain a `push` trigger.
- `launchpad`, `.launchpad/`, `AGENTS.md` and the Deploy workflow MUST NOT be removed or renamed.

## Workflow

- Keep specs and plans short: enough to agree on what to build, no more.
- Code review and pull requests are optional.
- Before the demo, check that the app runs and `/` returns 200.

## Governance

This constitution guides Spec Kit specs, plans and tasks for this repo. Where a template asks for
more rigor than these principles require, these principles win. `AGENTS.md` wins over this
document on platform and data rules.

Anyone on the team may amend it by agreeing with the team and editing this file. Versions follow
semantic versioning: MAJOR for removed or redefined principles, MINOR for new ones, PATCH for
wording. There are no formal compliance reviews; just sanity-check plans against Principle IV.

**Version**: 1.0.0 | **Ratified**: 2026-12-12 | **Last Amended**: 2026-12-12
