/**
 * Local-only check of the analysis engine on a FIT file: prints the verdict and findings, writes nothing.
 * Usage: npx tsx scripts/analyse-fit.ts path/to/file.fit [--max-hr 190] [--run-type easy]
 * Without --max-hr it falls back to the max heart rate stored in the file's profile.
 * Real files hold location and health data: never commit them.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { deriveActivity } from "../src/lib/activity/derive";
import { analyseActivity } from "../src/lib/analysis/analyse";
import { inputFromParsed } from "../src/lib/analysis/from-parsed";
import { parseFit } from "../src/lib/import/fit";

const args = process.argv.slice(2);
const path = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
if (!path) {
  console.error(
    "Usage: npx tsx scripts/analyse-fit.ts path/to/file.fit [--max-hr 190] [--run-type easy]",
  );
  process.exit(1);
}

try {
  const parsed = parseFit(new Uint8Array(readFileSync(path)), basename(path));
  const maxHrArg = flag("--max-hr");
  const maxHr = maxHrArg != null ? Number(maxHrArg) : (parsed.profileHints?.maxHr ?? null);
  if (maxHr != null && !(maxHr > 0)) throw new Error(`Invalid --max-hr: ${maxHrArg}`);
  const runType = (flag("--run-type") ?? null) as Parameters<typeof inputFromParsed>[2]["runType"];

  const derived = deriveActivity(parsed, {
    maxHr,
    restingHr: null,
    zoneMethod: "watch",
    birthYear: null,
    watchBounds: null,
  });
  const result = analyseActivity(inputFromParsed(parsed, derived, { runType, maxHr }));

  console.log(`File:     ${basename(path)}`);
  console.log(`Sport:    ${parsed.sport}  (run/walk: ${parsed.isRunWalk})`);
  console.log(`Max HR:   ${maxHr ?? "-"}   Run type: ${runType ?? "-"}`);
  console.log(`Verdict:  ${result.verdict}  (engine ${result.engineVersion})`);
  console.log(`HR zones: ${result.hrZoneSeconds ? result.hrZoneSeconds.join(", ") : "-"}`);
  console.log(`\nFindings (${result.findings.length})`);
  for (const f of result.findings) {
    console.log(`\n[${f.kind}] ${f.code}  ${f.title}`);
    console.log(`  ${f.explanation}`);
    console.log(`  evidence:   ${JSON.stringify(f.evidence)}`);
    if (f.suggestion) console.log(`  suggestion: ${f.suggestion}`);
  }
  console.log(`\nNot assessed (${result.notAssessed.length})`);
  for (const n of result.notAssessed) console.log(`  ${n.area}: ${n.reason}`);
} catch (e) {
  console.error(`Could not analyse ${path}: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
