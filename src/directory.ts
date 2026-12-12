// People, teams, positions and leaders, read from Planning Center and never stored.
// Results are cached for 5 minutes (the practice API allows 100 requests per 20 seconds), and the
// old copy is used if a refresh fails, so a Planning Center hiccup doesn't empty the app.

import { pcoGet, type PcoLink, type PcoRecord } from "./pco.ts";

export type Person = { id: string; firstName: string; lastName: string };
export type Team = { id: string; name: string; memberIds: string[]; leaderIds: string[] };
export type Position = { id: string; name: string; teamId: string };

export type Directory = {
  teams(): Promise<Team[]>;
  positions(): Promise<Position[]>;
  person(id: string): Promise<Person | undefined>;
  search(name: string): Promise<Person[]>;
  findByEmail(email: string): Promise<Person | undefined>;
  positionsOf(personId: string): Promise<Position[]>;
};

export const fullName = (p: Person) => `${p.firstName} ${p.lastName}`;

const FIVE_MINUTES = 5 * 60 * 1000;

export function makeCache(ttlMs = FIVE_MINUTES, now = Date.now) {
  const stored = new Map<string, { value: unknown; at: number }>();
  const loading = new Map<string, Promise<unknown>>();
  return async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = stored.get(key);
    if (hit && now() - hit.at < ttlMs) return hit.value as T;
    let pending = loading.get(key) as Promise<T> | undefined;
    if (!pending) {
      pending = load()
        .then((value) => {
          stored.set(key, { value, at: now() });
          return value;
        })
        .finally(() => loading.delete(key));
      loading.set(key, pending);
    }
    try {
      return await pending;
    } catch (error) {
      if (hit) return hit.value as T;
      throw error;
    }
  };
}

/** Every record of a list, following `links.next` across pages. */
async function pcoAll(path: string): Promise<PcoRecord[]> {
  const records: PcoRecord[] = [];
  let next: string | undefined = path;
  while (next) {
    const page: Awaited<ReturnType<typeof pcoGet<PcoRecord[]>>> = await pcoGet<PcoRecord[]>(next);
    records.push(...page.data);
    const link = page.links?.next;
    next = link ? new URL(link).pathname + new URL(link).search : undefined;
  }
  return records;
}

const linked = (record: PcoRecord, name: string) => (record.relationships?.[name]?.data as PcoLink | null)?.id;
const text = (record: PcoRecord, name: string) => String(record.attributes[name] ?? "");
const toPerson = (r: PcoRecord): Person => ({ id: r.id, firstName: text(r, "first_name"), lastName: text(r, "last_name") });

export function createDirectory(): Directory {
  const cached = makeCache();

  const teams = () =>
    cached("teams", async () => {
      const found: Team[] = [];
      for (const team of await pcoAll("/services/v2/teams?per_page=100")) {
        const [members, leaders] = await Promise.all([
          pcoAll(`/services/v2/teams/${team.id}/people?per_page=100`),
          pcoAll(`/services/v2/teams/${team.id}/team_leaders?per_page=100`),
        ]);
        found.push({
          id: team.id,
          name: text(team, "name"),
          memberIds: members.map((m) => m.id),
          leaderIds: leaders.map((l) => linked(l, "person")).filter((id) => id !== undefined),
        });
      }
      return found;
    });

  const positions = () =>
    cached("positions", async () => {
      const found: Position[] = [];
      for (const team of await teams()) {
        for (const p of await pcoAll(`/services/v2/teams/${team.id}/team_positions?per_page=100`)) {
          found.push({ id: p.id, name: text(p, "name"), teamId: team.id });
        }
      }
      return found;
    });

  return {
    teams,
    positions,

    person: (id) =>
      cached(`person:${id}`, async () => {
        if (!/^\d+$/.test(id)) return undefined; // ids come from URLs and cookies
        try {
          return toPerson((await pcoGet<PcoRecord>(`/people/v2/people/${id}`)).data);
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("PCO 404")) return undefined;
          throw error;
        }
      }),

    async search(name) {
      const term = name.replaceAll("%", "").trim();
      if (!term) return [];
      const query = new URLSearchParams({ "where[search_name]": term, order: "last_name", per_page: "100" });
      return (await pcoAll(`/people/v2/people?${query}`)).map(toPerson);
    },

    async findByEmail(email) {
      const address = email.replaceAll("%", "").trim();
      if (!address) return undefined;
      const query = new URLSearchParams({ "where[emails][address]": address, per_page: "1" });
      const [record] = (await pcoGet<PcoRecord[]>(`/people/v2/people?${query}`)).data;
      return record && toPerson(record);
    },

    positionsOf: (personId) =>
      cached(`positionsOf:${personId}`, async () => {
        const assigned = await pcoAll(
          `/services/v2/people/${personId}/person_team_position_assignments?include=team_position.team&per_page=100`,
        );
        const ids = new Set(assigned.map((a) => linked(a, "team_position")));
        return (await positions()).filter((p) => ids.has(p.id));
      }),
  };
}
