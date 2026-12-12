// Demo users added while the app is running, mixed in with the invented Planning Center so the rest
// of the app can't tell them apart. Read into memory once per request (`refresh`), so asking who
// someone is never queries the database in the middle of a transaction.

import { asc, count } from "drizzle-orm";
import type { Db } from "./db.ts";
import { fullName, type Directory, type Person } from "./directory.ts";
import { RuleError } from "./rewards.ts";
import { demoPeople } from "./schema.ts";

/** Far above any Planning Center id. */
const FIRST_ID = 900_000;
/** The link is public, so there's a ceiling. */
const MOST = 500;

type Joined = Person & { positionId: string };

export type Joinable = Directory & {
  refresh(): Promise<void>;
  joined(): Person[];
  join(input: { firstName: unknown; lastName: unknown; positionId: unknown }): Promise<Person>;
};

const clean = (value: unknown) => String(value ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim();

export function withDemoPeople(base: Directory, db: Db): Joinable {
  let added: Joined[] = [];

  async function refresh() {
    const rows = await db.select().from(demoPeople).orderBy(asc(demoPeople.id));
    added = rows.map((r) => ({
      id: String(FIRST_ID + r.id), firstName: r.firstName, lastName: r.lastName, positionId: r.positionId,
    }));
  }
  const find = (id: string) => added.find((p) => p.id === id);
  const plain = ({ id, firstName, lastName }: Joined): Person => ({ id, firstName, lastName });

  return {
    refresh,
    joined: () => added.map(plain),

    async join(input) {
      const firstName = clean(input.firstName);
      const lastName = clean(input.lastName);
      const position = (await base.positions()).find((p) => p.id === input.positionId);
      if (!firstName || firstName.length > 30 || lastName.length > 30) {
        throw new RuleError("A first name of up to 30 characters is needed.");
      }
      if (!position) throw new RuleError("Pick where you'll serve.");
      const [{ total }] = await db.select({ total: count() }).from(demoPeople) as [{ total: number }];
      if (total >= MOST) throw new RuleError("The demo is full.");
      const [row] = await db.insert(demoPeople).values({ firstName, lastName, positionId: position.id }).returning();
      await refresh();
      return plain(find(String(FIRST_ID + row!.id))!);
    },

    positions: () => base.positions(),
    findByEmail: (email) => base.findByEmail(email),

    async teams() {
      const positions = await base.positions();
      return (await base.teams()).map((team) => {
        const ids = new Set(positions.filter((p) => p.teamId === team.id).map((p) => p.id));
        return { ...team, memberIds: [...team.memberIds, ...added.filter((p) => ids.has(p.positionId)).map((p) => p.id)] };
      });
    },

    async person(id) {
      const mine = find(id);
      return mine ? plain(mine) : base.person(id);
    },

    async search(name) {
      const term = name.trim().toLowerCase();
      if (!term) return [];
      const mine = added.filter((p) => fullName(p).toLowerCase().includes(term)).map(plain);
      return [...mine, ...await base.search(name)].slice(0, 100);
    },

    async positionsOf(personId) {
      const mine = find(personId);
      if (!mine) return base.positionsOf(personId);
      return (await base.positions()).filter((p) => p.id === mine.positionId);
    },
  };
}
