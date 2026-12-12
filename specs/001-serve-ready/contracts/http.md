# Contract: pages and actions

Forms post and redirect (303). Signed-out visitors to a private page go to `/sign-in`. A forbidden
action returns 403; an unknown id returns 404.

## Public

| Route | Does |
|---|---|
| `GET /` | Welcome page, always 200 without a database or PCO call (health check) |
| `GET /sign-in`, `POST /sign-in` | Email or demo-person picker |
| `POST /sign-out` | Clear the cookie |
| `GET /share/:token` | One shared card (highest opened tier); 404 when sharing is off |

## Signed-in volunteer (own data only)

| Route | Does |
|---|---|
| `GET /me` | Teams, card collection, XP, level, awards, collected extras, waiting rewards |
| `GET /me/positions/:positionId` | Steps by tier, next step, checkpoints |
| `POST /me/rewards/:id/open` | Open a sealed reward; returns JSON `{xp, levelUp, checkpoints, cards, awards, extra}` |
| `POST /me/check-in` | `kind` is `served` (default) or `attended`; each once a week, a repeat changes nothing |
| `POST /me/cards/:positionId/share` | `on=true` or `false` |
| `POST /me/cards/:positionId/frame` | `frame=` a collected frame, or `none`; 403 if not collected |

## Any leader

| Route | Does |
|---|---|
| `GET /lookup?q=` | Search by name |
| `GET /lookup/:personId` | Status and tier per position; read-only steps |

## Leader of that team

| Route | Does |
|---|---|
| `GET /lead` | My teams, members and paths |
| `GET /lead/people/:personId/positions/:positionId` | Sign-off screen |
| `POST /lead/people/:personId/paths/:pathId/steps/:stepId/sign` | Step must be in the path, and the path one of the person's |
| `POST /lead/people/:personId/paths/:pathId/steps/:stepId/undo` | Signing team or step's owning team only |
| `POST /lead/people/:personId/paths/:pathId/assign` | Give a tier 2–5 path |
| `POST /lead/people/:personId/paths/:pathId/order` | Move a step up, down or last |
| `GET /lead/positions/:positionId/paths/:tier` | Path builder |
| `POST /lead/positions/:positionId/paths/:tier` | Start an empty draft |
| `POST /lead/paths/:pathId/publish` | Publish a draft; 400 if it has no steps |
| `POST /lead/paths/:pathId/steps` | Add a new, shared (`use`) or copied (`copy`) step |
| `POST /lead/paths/:pathId/steps/:stepId` | Edit, move, checkpoint or archive |
| `POST /lead/positions/:positionId/copy-path` | Copy another team's path, choosing use or copy per step |
