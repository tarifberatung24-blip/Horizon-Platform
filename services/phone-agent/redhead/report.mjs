/**
 * The owner's RedHead report, from the calls kept on the phone server:
 *   node redhead/report.mjs [data folder]
 * Prints what was caught, which mistakes have a permanent rule, and what is still open.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RULES } from "./learned.mjs";

export function ownerReport(reports, rules = RULES) {
  const checked = reports.filter((report) => report.check);
  const returned = checked.filter((report) => report.check.status === "returned");
  const caught = new Map();
  for (const report of returned) {
    for (const note of report.check.notes) caught.set(note.id, { bg: note.bg, times: (caught.get(note.id)?.times ?? 0) + 1, last: report.startedAt });
  }
  const covered = (id) => rules.some((rule) => rule.id === id && rule.promptRule);
  const row = ([, { bg, times, last }]) => `- ${bg}: ${times} пъти, последно ${String(last).slice(0, 10)}`;
  const list = (rows) => (rows.length ? rows.join("\n") : "- няма");
  return [
    "# ⛑️ RedHead: доклад",
    `Проверени разговори: ${checked.length}. Минали: ${checked.length - returned.length}. Върнати с бележки: ${returned.length}. Без проверка (нямало разговор или стари): ${reports.length - checked.length}.`,
    `## Хванато\n${list([...caught].map(row))}`,
    `## Поправено с постоянно правило и тест\n${list(rules.map((rule) => `- ${rule.added}: ${rule.bg}`))}`,
    `## Остава (хванато, но още без правило за агента)\n${list([...caught].filter(([id]) => !covered(id)).map(row))}`,
  ].join("\n\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const folder = process.argv[2] ?? (await import("../config.mjs")).loadConfig().dataDir;
  const reports = [];
  for (const id of await readdir(folder)) {
    try {
      reports.push(JSON.parse(await readFile(path.join(folder, id, "report.json"), "utf8")));
    } catch {
      // A call still under way has no report yet.
    }
  }
  console.log(ownerReport(reports));
}
