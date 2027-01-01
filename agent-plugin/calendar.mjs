import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { homedir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { sync, expandRecurringEvent } from "node-ical";
const source = process.env.PRAGUE_ICS;
const mode = process.env.PRAGUE_MODE || "ask";
const interval = Number(process.env.PRAGUE_INTERVAL || 15);
const activity = process.env.PRAGUE_ACTIVITY || "general";
const dir = process.env.PRAGUE_STATE || join(homedir(), ".prague-safety");
const state = join(dir, "seen.json");
const base = "https://prague-safety-map.louies2809.chatgpt.site";
if (
  !source ||
  !["ask", "auto"].includes(mode) ||
  !["parking", "cycling", "walking", "general"].includes(activity) ||
  !Number.isInteger(interval) ||
  interval < 5 ||
  interval > 1440
)
  throw Error(
    "Set PRAGUE_ICS and valid mode, activity and interval. See README.md.",
  );
async function poll() {
  let text;
  if (source.startsWith("https://")) {
    const r = await fetch(source, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw Error();
    text = await r.text();
  } else text = await readFile(source, "utf8");
  if (text.length > 10000000 || !text.includes("BEGIN:VCALENDAR"))
    throw Error();
  const now = new Date(),
    end = new Date(+now + 7 * 86400000);
  const seen = JSON.parse(
    await readFile(state, "utf8").catch((e) => {
      if (e.code === "ENOENT") return "{}";
      throw e;
    }),
  );
  for (const key in seen) if (seen[key] < +now) delete seen[key];
  for (const event of Object.values(sync.parseICS(text))) {
    if (event.type !== "VEVENT" || event.status === "CANCELLED" || !event.start)
      continue;
    for (const instance of expandRecurringEvent(event, {
      from: now,
      to: end,
      includeOverrides: true,
      excludeExdates: true,
    })) {
      const occ = instance.event,
        place = String(occ.location?.val ?? occ.location ?? "").trim();
      if (
        !place ||
        place.length > 100 ||
        occ.status === "CANCELLED" ||
        instance.start < now ||
        /https?:|@|[\r\n]/i.test(place)
      )
        continue;
      if (!/\b(praha|prague)\b/i.test(place) && process.env.PRAGUE_ONLY !== "1")
        continue;
      const id = createHash("sha256")
        .update(
          JSON.stringify([event.uid, instance.start, place, mode, activity]),
        )
        .digest("hex");
      if (seen[id]) continue;
      const out = {
        type: "prague-event",
        start: instance.start,
        mode,
        activity,
      };
      if (mode === "ask") {
        out.question =
          "Would you like to compare historical police reports near the Prague destination for this event?";
      } else {
        const r = await fetch(base + "/api/destination", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ place, activity }),
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) throw Error();
        out.result = await r.json();
      }
      console.log(JSON.stringify(out));
      seen[id] = +instance.start;
    }
  }
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(state + ".tmp", JSON.stringify(seen), { mode: 0o600 });
  await rename(state + ".tmp", state);
}
const once = process.argv.includes("--once");
do {
  try {
    await poll();
  } catch {
    console.error(
      "Calendar check failed. Verify the input, network and state directory.",
    );
    if (once) process.exitCode = 1;
  }
  if (!once) await wait(interval * 60000);
} while (!once);
