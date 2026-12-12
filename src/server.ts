// Starts the app on $PORT (the Launchpad sets it to 8080). This is the one contract that matters.

import { createApp } from "./app.ts";
import { openDb } from "./db.ts";
import { createDirectory } from "./directory.ts";
import { seedIfEmpty } from "./seed.ts";

const port = Number(process.env.PORT ?? 8080);
const { db, kind } = await openDb();
const directory = createDirectory();

createApp(db, directory).listen(port, async () => {
  const where = kind === "local" ? "the built-in local database (./.data)" : "your team's database";
  console.log(`Listening on http://localhost:${port}, using ${where}`);

  // After listening, so the health check never waits for it.
  try {
    if (await seedIfEmpty({ db, directory })) console.log("Loaded the sample training data.");
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : "unknown error";
    console.error(`Couldn't load the sample data (is the Practice Planning Center running?): ${reason}`);
    console.error("It will try again on the next start.");
  }
});
