// Planning Center client. Talks to the Practice Planning Center by default; point PCO_BASE_URL,
// PCO_APP_ID and PCO_SECRET at real PCO (your own Personal Access Token) to switch.
// Guide: PCO.md

export type PcoLink = { type: string; id: string };

export type PcoRecord = {
  type: string;
  id: string;
  attributes: Record<string, unknown>;
  relationships?: Record<string, { data: PcoLink | PcoLink[] | null }>;
};

export type PcoResponse<T = PcoRecord | PcoRecord[]> = {
  data: T;
  included?: PcoRecord[];
  meta?: Record<string, unknown>;
  links?: { self?: string; next?: string; prev?: string };
};

/** GET a PCO path such as "/people/v2/people?per_page=10". Throws "PCO <status> for <path>". */
export async function pcoGet<T = PcoRecord | PcoRecord[]>(path: string): Promise<PcoResponse<T>> {
  const base = process.env.PCO_BASE_URL ?? "http://127.0.0.1:4010";
  const appId = process.env.PCO_APP_ID ?? "pco_practice_app";
  const secret = process.env.PCO_SECRET ?? "pco_practice_secret";
  const auth = Buffer.from(`${appId}:${secret}`).toString("base64");
  const res = await fetch(base + path, {
    headers: { Authorization: `Basic ${auth}`, "User-Agent": "launchpad-team-app" },
  });
  if (res.status === 429) {
    const wait = Number(res.headers.get("Retry-After") ?? "1");
    await new Promise((r) => setTimeout(r, wait * 1000));
    return pcoGet(path);
  }
  // No query or response body: they can hold names and emails, and errors end up in the logs.
  if (!res.ok) throw new Error(`PCO ${res.status} for ${path.split("?")[0]}`);
  return (await res.json()) as PcoResponse<T>;
}
