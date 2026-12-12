# Practice Planning Center: the guide

> **Serve Ready doesn't run this server for now.** The app reads the invented records in
> `pco-data/` directly (`src/directory.ts`) and never contacts Planning Center, real or practice.
> The `check` command below still works for validating edits to `pco-data/`. The rest of this guide
> is for if a real connection is added later.

A stand-in for [Planning Center's API](https://developer.planning.center/docs/) (PCO). It answers
every documented address of PCO's eight products in PCO's exact layout, using an **invented
church**. Build against it, demo with it, and switch to the real thing later by changing three
settings.

> **The rule:** never ask for, paste, or use real Planning Center credentials or the church's
> real PCO data. Everything here is invented and safe to share. The practice credentials below
> are published on purpose.

## 1. Start, stop, reset

```sh
npx -y github:Celebration-Dev-Connect/pco-practice-api          # serve on http://localhost:4010
npx -y github:Celebration-Dev-Connect/pco-practice-api check    # check pco-data/ and exit
```

No Node? Use Docker:
`docker run --rm -p 4010:4010 -v "$PWD/pco-data:/pco/data" ghcr.io/celebration-dev-connect/pco-practice-api --host 0.0.0.0`.

- It serves `./pco-data` when that folder exists, else the built-in church. Ctrl+C stops it.
- Writes (POST, PATCH, DELETE) live in memory only. Restart it, or reset:
  `curl -X POST -u pco_practice_app:pco_practice_secret -A my-app http://localhost:4010/_practice/reset`.
- `GET http://localhost:4010/` lists the products, versions and credentials.
- Inside your deployed app it runs on `127.0.0.1:4010`, next to your app. `pco init` set that up.

| Setting | Practice value | Real PCO (later, your own account) |
|---|---|---|
| `PCO_BASE_URL` | `http://127.0.0.1:4010` | `https://api.planningcenteronline.com` |
| `PCO_APP_ID` | `pco_practice_app` | your Personal Access Token's Application ID |
| `PCO_SECRET` | `pco_practice_secret` | your Personal Access Token's Secret |

OAuth-style apps can send `Authorization: Bearer pco_practice_token` instead.

## 2. How PCO's API works, in one screen

```sh
curl -s -u pco_practice_app:pco_practice_secret -A my-app "http://localhost:4010/people/v2/people?per_page=5&include=emails&order=last_name"
```

- **Addresses**: `/<product>/v2/<things>`, `/<things>/<id>`, and nested lists like
  `/people/<id>/emails`. Each product's root (`/people/v2`) returns its organization.
- **Auth**: HTTP Basic with app id and secret (a Personal Access Token), or an OAuth bearer
  token. Every request also needs a **User-Agent** header, or you get 403.
- **Layout** ([JSON:API](https://jsonapi.org)): `data` is a record or a list of
  `{type, id, attributes, relationships, links}`. Ids are strings. Times are UTC ISO 8601,
  dates are `YYYY-MM-DD`. Lists also carry `included`, `links {self, next, prev}`, and
  `meta {total_count, count, next.offset, can_include, can_order_by, can_query_by, parent}`.
- **Paging**: `per_page` 1–100 (default 25) and `offset`. Follow `links.next` until it's gone.
- **Filtering**: `where[first_name]=mary` (case-insensitive), `where[last_name]=%son` (`%` at
  either end means ends-with / starts-with), `where[birthdate][gte]=2000-01-01` (`gt`, `gte`,
  `lt`, `lte`), `where[emails][address]=mary%` (through a link). Each address lists what it
  accepts in `meta.can_query_by`. Named scopes: `filter=future`.
- **Sorting**: `order=last_name`, `order=-sort_date` (newest first), comma lists.
- **Linked records**: `include=emails,households.people` puts them in `included` once each,
  and fills `relationships.<name>.data`.
- **Writes**: `POST` / `PATCH` with `{"data":{"type":"Person","attributes":{...}}}`. Only the
  attributes PCO allows for that record are accepted (others: 422). Links are set with
  `<name>_id` attributes such as `primary_campus_id`. `DELETE` returns 204.
- **Errors**: `{"errors":[{"status":"404","title":"Not Found","detail":"..."}]}`. 400 bad
  query, 401 credentials, 403 no User-Agent, 404 missing, 422 bad write, 429 too many.
- **Rate limit**: 100 requests per 20 seconds per credential. Every response has
  `X-PCO-API-Request-Rate-Limit`, `-Period` and `-Count` headers. 429 comes with `Retry-After`
  (seconds): wait that long, then retry. Read the headers instead of hard-coding the numbers.
- **Versions**: each product has dated versions, chosen with an `X-PCO-API-Version` header.
  The stand-in serves one pinned version per product (listed below) and always says which.

## 3. The eight products

Each lists its pinned version, the main record types (key fields → links), and requests that
work against the invented church. Paths are relative to `http://localhost:4010`.

### People (version 2026-10-05)

`Person` (first_name, last_name, birthdate, child, membership) → emails, phone_numbers,
addresses, households, primary_campus. `Household` (name) → people. `Email`, `PhoneNumber`,
`Address` → person. `Campus` (name, street, city).

- `GET /people/v2/people?where[last_name]=example&include=emails,phone_numbers`
- `GET /people/v2/people/1001?include=households.people`
- `GET /people/v2/households?order=name&per_page=10`

### Services (version 2018-11-01)

`ServiceType` → plans, teams. `Plan` (title, dates, sort_date, series_title) → items,
plan_times, team_members. `Item` (title, item_type, sequence) → song. `Song` (title, author).
`Team` → team_positions, people. `PlanPerson` (name, status `C`/`U`/`D`,
team_position_name) → person, team, plan. Scheduled volunteers are a plan's `team_members`.

- `GET /services/v2/service_types/1/plans?filter=future&order=sort_date&per_page=1`
- `GET /services/v2/service_types/1/plans/7/team_members?include=person,team&per_page=50`
- `GET /services/v2/service_types/1/plans/7/items?include=song`

### Groups (version 2026-11-10)

`GroupType` (Faith, Fun, Formation) → groups. `Group` (name, schedule, memberships_count) →
group_type, memberships, events. `Membership` (role `leader`/`member`, joined_at) → person,
group. `Event` (name, starts_at) → group.

- `GET /groups/v2/groups?include=group_type&order=name`
- `GET /groups/v2/groups/1/memberships?include=person&where[role]=leader`
- `GET /groups/v2/groups/1/events?order=starts_at`

### Check-Ins (version 2025-05-28, read-only)

`Event` (Celebration Kids: Sunday, RIZN Youth: Friday) → event_periods, locations,
check_ins. `CheckIn` (first_name, last_name, kind, security_code, created_at) → person,
locations, event_period. `Location` (the Kids classes and the youth room).

- `GET /check-ins/v2/events/1/check_ins?include=person,locations&order=-created_at`
- `GET /check-ins/v2/events/1/locations`
- `GET /check-ins/v2/events/2/event_periods?order=-starts_at&per_page=4`

### Giving (version 2019-10-18)

`Fund` (General, Missions, Building, Benevolence, Christmas Offering). `Batch` (weekly) →
donations. `Donation` (amount_cents, received_at, payment_method) → person, batch,
designations. `Designation` (amount_cents) → fund. Amounts are in cents, CAD.

- `GET /giving/v2/funds`
- `GET /giving/v2/donations?where[received_at][gte]=2026-11-01T00:00:00Z&include=designations.fund`
- `GET /giving/v2/batches/12/donations?per_page=5`

### Calendar (version 2026-06-22)

`Event` (name, description, featured) → event_instances, owner. `EventInstance` (starts_at,
ends_at, location) → event.

- `GET /calendar/v2/event_instances?order=starts_at&include=event`
- `GET /calendar/v2/events?where[featured]=true`
- `GET /calendar/v2/events/2/event_instances`

### Registrations (version 2025-05-01, read-only)

`Signup` (name, open_at, close_at) → registrations, attendees. `Registration` →
registrant_contact. `Attendee` (name, active, waitlisted) → person, registration.

- `GET /registrations/v2/signups`
- `GET /registrations/v2/signups/1/attendees?include=person`
- `GET /registrations/v2/signups/5/registrations`

### Publishing (version 2024-03-25)

`Channel` (Sunday Messages) → series, episodes. `Series` (title) → channel. `Episode` (title,
published_live_at, video_url) → series, speakerships → speaker.

- `GET /publishing/v2/episodes?order=-published_live_at&include=series&per_page=5`
- `GET /publishing/v2/series`
- `GET /publishing/v2/channels/1/episodes?per_page=3`

## 4. The invented church at a glance

Celebration Church, 7215 Argyll Road, Edmonton (one campus, id 1). Sundays at 9:00, 10:30 and
12:00. Everything about people is invented: emails are `@example.com` / `@example.org`, phones
are `780-555-01xx`.

| Start from | Id | What it is |
|---|---|---|
| Person | 1001 | Mary Example, in household 1 (the Example household) |
| People | 1001–1220 | 220 people in 84 households; children have `child: true` |
| Service type | 1 | Sunday Services (2 RIZN Youth, 3 Celebration Kids, 4 Special Events) |
| Plans | 1–8 | Sunday Services, Oct 25 to Dec 13, 2026; plan 7 is Dec 6 |
| Teams | 1–12 | Worship, Production, Film, Greeting, Ushers, Parking, Cafe, Hospitality, … |
| Group | 1 | Tuesday Morning Bible Study (18 groups, 3 group types) |
| Check-ins event | 1, 2 | Celebration Kids: Sunday; RIZN Youth: Friday (12 weeks each) |
| Fund | 1 | General (5 funds; 12 weekly batches; about 860 donations) |
| Calendar event | 2 | Christmas in Edmonton (24 events) |
| Signup | 1 | Water Baptism (5 signups) |
| Series | 1 | Let the Light In (3 series, 16 episodes, all by "Guest Speaker") |

The same person id is the same person in every product: person 1001 is a group member, a
volunteer, and a donor.

## 5. Editing your data

`pco-data/<product>/<Type>.json` holds one JSON array per record type, with PCO's own field
names. Edit freely, then run `check`. The stand-in checks again on start and refuses bad
files, naming the file, the record, and the problem.

```json
{ "id": "1221", "attributes": { "first_name": "Zoe", "last_name": "Okafor" }, "relationships": { "primary_campus": "1" } }
```

- `id`: a string of digits, unique in its file.
- `attributes`: only that type's attributes (see `catalog.json` in the stand-in repo, or any
  response). Dates `2026-12-12`, times `2026-12-12T16:00:00Z`.
- `relationships`: one id (`"person": "1221"`) or a list (`"people": ["1001", "1221"]`).
  Every id must exist. People are shared, so links to `Person` in any product use
  `people/Person.json`.

**Add a person with an email.** Append the record above to `people/Person.json`, then add to
`people/Email.json`:

```json
{ "id": "500", "attributes": { "address": "zoe.okafor@example.org", "location": "Home", "primary": true }, "relationships": { "person": "1221" } }
```

**Add them to a group.** In `groups/Membership.json`:

```json
{ "id": "500", "attributes": { "role": "member", "joined_at": "2026-12-01T19:00:00Z" }, "relationships": { "group": "1", "person": "1221" } }
```

**Schedule them on Sunday.** In `services/PlanPerson.json` (`status` is `C` confirmed, `U`
unconfirmed, or `D` declined):

```json
{ "id": "500", "attributes": { "name": "Zoe Okafor", "status": "C", "team_position_name": "Host" }, "relationships": { "plan": "7", "person": "1221", "team": "8", "service_type": "1" } }
```

Then:

```sh
npx -y github:Celebration-Dev-Connect/pco-practice-api check
# ✓ pco-data is valid (4772 records)
```

A typo fails clearly:

```text
pco-data/people/Person.json record 1221: Person has no attribute 'frist_name' (did you mean 'first_name'?)
```

Coding agents can do this for you ("add 12 volunteers to the Hospitality team for Sunday").
Ask them to run `check` afterwards. Record types without a file start empty; add a file named
after the type (for example `people/Note.json`) to give them data.

## 6. Known differences from real PCO

- One organization, and everything is visible: there are no per-user permissions.
- Named `filter=` scopes: common ones are simulated (`future`, `past`, `confirmed`,
  `not_declined`, `succeeded`, `regular`, `guest`, `volunteer`, `active`, `waitlist`, …). Others
  are accepted, ignored, and flagged in an `X-PCO-Practice-Note` header.
- `future` / `past` use the real clock. Set `PCO_PRACTICE_NOW=2026-12-01T00:00:00Z` to pin it.
- Search-style attributes (`search_name`, `search_name_or_email`) match any part of the text.
- Many-to-one links that PCO documents as lists (a person's `marital_status`) return 0 or 1
  record.
- Avatars and file URLs point to placeholders, and uploads aren't supported.
- Action addresses (POSTs such as `.../plans/7/autoschedule`) answer as documented but change
  nothing.
- Webhooks aren't sent, and `/oauth/*` isn't served: use the practice bearer token directly.
- Writes are lost on restart or reset.

## 7. Webhooks

PCO POSTs an `EventDelivery` to your URL for subscribed events, for example
`people.v2.events.person.updated`. The body is JSON:API; `data[0].attributes` has `name`,
`attempt`, and `payload` (a JSON **string** holding the changed record in the layout above).
Verify the `X-PCO-Webhooks-Authenticity` header: it's the hex HMAC-SHA256 of the raw request
body, keyed with your subscription's secret. Answer 2xx quickly. PCO retries failures up to 16
times, and a 410 response deactivates the subscription. To test a receiver, POST such a body to
it yourself; the stand-in doesn't send any.

## 8. Where the full detail is

- Every address, field and query option, per product:
  [catalog.json](https://github.com/Celebration-Dev-Connect/pco-practice-api/blob/main/catalog.json)
  (compiled) and PCO's own OpenAPI documents in
  [openapi/](https://github.com/Celebration-Dev-Connect/pco-practice-api/tree/main/openapi).
- Each response's `meta.can_include`, `can_order_by` and `can_query_by` say what that address
  accepts.
- PCO's docs: <https://developer.planning.center/docs/> and the API reference at
  <https://api.planningcenteronline.com/docs/apps>.
