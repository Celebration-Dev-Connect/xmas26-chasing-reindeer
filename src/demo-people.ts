// Demo users added while the app is running, mixed in with the invented Planning Center so the rest
// of the app can't tell them apart. Read into memory once per request (`refresh`), so asking who
// someone is never queries the database in the middle of a transaction.

import { asc, count } from "drizzle-orm";
import type { Db } from "./db.ts";
import { fullName, ledPositionIds, type Directory, type Person } from "./directory.ts";
import { RuleError } from "./rewards.ts";
import { addedPositions, demoPeople } from "./schema.ts";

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

async function createPerson(db: Db, positions: Directory["positions"], input: {
  firstName: unknown; lastName: unknown; positionId: unknown;
}): Promise<string> {
  const firstName = clean(input.firstName);
  const lastName = clean(input.lastName);
  const position = (await positions()).find((p) => p.id === input.positionId);
  if (!firstName || firstName.length > 30 || lastName.length > 30) {
    throw new RuleError("A first name of up to 30 characters is needed.");
  }
  if (!position) throw new RuleError("Pick where you'll serve.");
  const [{ total }] = await db.select({ total: count() }).from(demoPeople) as [{ total: number }];
  if (total >= MOST) throw new RuleError("The demo is full.");
  const [row] = await db.insert(demoPeople).values({ firstName, lastName, positionId: position.id }).returning();
  return String(FIRST_ID + row!.id);
}

/**
 * A lead adding someone to one of their positions, by name: someone already here gets the position as
 * well, and a new name becomes a new demo person.
 */
export async function addToPosition(
  { db, directory }: { db: Db; directory: Directory },
  { leadId, name, positionId }: { leadId: string; name: unknown; positionId: unknown },
): Promise<"added" | "created"> {
  const position = (await directory.positions()).find((p) => p.id === positionId && !p.shared);
  if (!position || !(await ledPositionIds(directory, leadId)).has(position.id)) {
    throw new RuleError("You can only add people to positions you lead.", 403);
  }
  const wanted = clean(name);
  if (!wanted) throw new RuleError("Type the name of who to add.");
  const matches = (await directory.search(wanted)).filter((p) => fullName(p).toLowerCase() === wanted.toLowerCase());
  if (matches.length > 1) throw new RuleError("More than one person has that name.");

  const [person] = matches;
  if (!person) {
    const [firstName, ...rest] = wanted.split(" ");
    await createPerson(db, directory.positions, { firstName, lastName: rest.join(" "), positionId: position.id });
    return "created";
  }
  if ((await directory.positionsOf(person.id)).some((p) => p.id === position.id)) {
    throw new RuleError("They're already in that position.");
  }
  await db.insert(addedPositions).values({ personId: person.id, positionId: position.id, addedBy: leadId })
    .onConflictDoNothing();
  return "added";
}

export function withDemoPeople(base: Directory, db: Db): Joinable {
  let added: Joined[] = [];
  let extra: { personId: string; positionId: string }[] = [];

  async function refresh() {
    const rows = await db.select().from(demoPeople).orderBy(asc(demoPeople.id));
    added = rows.map((r) => ({
      id: String(FIRST_ID + r.id), firstName: r.firstName, lastName: r.lastName, positionId: r.positionId,
    }));
    extra = await db.select().from(addedPositions);
  }
  const find = (id: string) => added.find((p) => p.id === id);
  const plain = ({ id, firstName, lastName }: Joined): Person => ({ id, firstName, lastName });

  return {
    refresh,
    joined: () => added.map(plain),

    async join(input) {
      const id = await createPerson(db, base.positions, input);
      await refresh();
      return plain(find(id)!);
    },

    positions: () => base.positions(),
    findByEmail: (email) => base.findByEmail(email),

    async teams() {
      const positions = await base.positions();
      const holding = [...added.map((p) => ({ personId: p.id, positionId: p.positionId })), ...extra];
      return (await base.teams()).map((team) => {
        const ids = new Set(positions.filter((p) => p.teamId === team.id).map((p) => p.id));
        const theirs = holding.filter((h) => ids.has(h.positionId)).map((h) => h.personId);
        return { ...team, memberIds: [...new Set([...team.memberIds, ...theirs])] };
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
      const ids = new Set(extra.filter((e) => e.personId === personId).map((e) => e.positionId));
      if (mine) ids.add(mine.positionId);
      const own = mine ? [] : await base.positionsOf(personId);
      for (const position of own) ids.add(position.id);
      return (await base.positions()).filter((p) => ids.has(p.id));
    },
  };
}
