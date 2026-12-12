// "Serve one, sit one". Every week you serve or sit in a service keeps your streak going, and one week
// off doesn't end it. A month with at least one of each earns that month's snowflake, for keeps.
// Weeks are named by their Monday, as YYYY-MM-DD.

const DAY = 24 * 60 * 60 * 1000;
const shift = (week: string, days: number) => new Date(Date.parse(week) + days * DAY).toISOString().slice(0, 10);

/** The Monday of the Monday–Sunday week a moment falls in, on Edmonton's calendar. */
export function weekOf(date: Date): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/** A week belongs to the month its Sunday is in, as YYYY-MM. */
export const monthOf = (week: string) => shift(week, 6).slice(0, 7);

export const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-CA", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

/** The longest run of check-in weeks, counting only the weeks that have one. */
export function longestStreak(weeks: string[]): number {
  const sorted = [...new Set(weeks)].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((week, i) => {
    // At most one empty week between them.
    const follows = i > 0 && Date.parse(week) - Date.parse(sorted[i - 1]!) <= 14 * DAY;
    run = follows ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/** The run that's still alive: two empty weeks in a row end it. This week isn't empty until it's over. */
export function currentStreak(weeks: string[], thisWeek: string): number {
  const have = new Set(weeks);
  let week = have.has(thisWeek) ? thisWeek : shift(thisWeek, -7);
  let streak = 0;
  for (let empty = 0; empty < 2; week = shift(week, -7)) {
    if (have.has(week)) {
      streak++;
      empty = 0;
    } else empty++;
  }
  return streak;
}

/** Whether the week off has been used: check in before this week ends or the streak is gone. */
export function streakAtRisk(weeks: string[], thisWeek: string): boolean {
  const have = new Set(weeks);
  return currentStreak(weeks, thisWeek) > 0 && !have.has(thisWeek) && !have.has(shift(thisWeek, -7));
}

type Week = { week: string; served: boolean; attended: boolean };

/** What one month has so far. */
export function monthSoFar(checkins: Week[], month: string): { served: boolean; attended: boolean } {
  const weeks = checkins.filter((c) => monthOf(c.week) === month);
  return { served: weeks.some((c) => c.served), attended: weeks.some((c) => c.attended) };
}

/** The months that earned a snowflake, oldest first. */
export function snowflakes(checkins: Week[]): string[] {
  return [...new Set(checkins.map((c) => monthOf(c.week)))].sort().filter((month) => {
    const { served, attended } = monthSoFar(checkins, month);
    return served && attended;
  });
}
