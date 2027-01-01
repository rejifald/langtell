/**
 * Diagnostic report: why the classifier got things wrong, in terms of the data
 * that would fix it.
 *
 *   node --experimental-strip-types bench/src/report.ts
 */
import { ROSTER, classifyEngine } from "./engines.ts";
import { attribute, quantile, rankTokens, script } from "./mine.ts";
import { groupBy, loadCorpus, tally, trackA, trackB } from "./score.ts";
import { IN_ROSTER } from "./roster.ts";
import type { Row } from "./types.ts";

const out = (s: string) => process.stdout.write(s + "\n");
const rule = (t: string) => out(`\n${"─".repeat(78)}\n${t}\n${"─".repeat(78)}`);
const pct = (n: number) => (n * 100).toFixed(1) + "%";

const corpus = await loadCorpus();
const a = trackA(classifyEngine, corpus);
const b = trackB(classifyEngine, corpus);

rule("1. SCRIPT DISTRIBUTION OF IN-ROSTER SAMPLES");
out("  A profile declares one alphabet. A language written in two scripts has");
out("  half its samples outside its own profile's reach.\n");
for (const lang of IN_ROSTER) {
  const rows = a.filter((r) => r.sample.lang === lang.code);
  const scripts = groupBy(rows, (r) => script(r.sample.text));
  const parts = [...scripts]
    .sort((x, y) => y[1].length - x[1].length)
    .map(([s, rs]) => `${s} ${String(rs.length)} (${pct(tally(rs).accuracy)} acc)`);
  out(`  ${lang.code} ${lang.name.padEnd(12)} ${parts.join("   ")}`);
}

rule("2. CONFUSION — track A, where the errors actually go");
for (const lang of IN_ROSTER) {
  const wrong = a.filter((r) => r.sample.lang === lang.code && r.outcome === "wrong");
  if (wrong.length === 0) continue;
  const votes = [...groupBy(wrong, (r) => r.predicted)].sort((x, y) => y[1].length - x[1].length);
  const byRung = [...groupBy(wrong, (r) => String(r.rung))]
    .sort((x, y) => y[1].length - x[1].length)
    .map(([r, rs]) => `rung ${r}×${String(rs.length)}`);
  out(
    `  ${lang.code} → ${votes.map(([p, rs]) => `${p}×${String(rs.length)}`).join(" ")}` +
      `    [${byRung.join(", ")}]`,
  );
}

rule("3. IS IT A PROFILE GAP OR A SCORING BUG?");
out("  For every wrong answer: did the TRUE language have any distinctive");
out("  evidence in that text at all?");
out("    - none  → profile gap. The fix is vocabulary: add the missing signal.");
out("    - some  → scoring. The evidence was there and lost the count.\n");
for (const lang of IN_ROSTER) {
  const wrong = a.filter((r) => r.sample.lang === lang.code && r.outcome === "wrong");
  if (wrong.length === 0) continue;
  const gap = wrong.filter((r) => attribute(r, ROSTER).forTruth.length === 0).length;
  out(
    `  ${lang.code} ${lang.name.padEnd(12)} ${String(wrong.length).padStart(4)} wrong  ` +
      `→ profile gap ${String(gap).padStart(4)} (${pct(gap / wrong.length)})  ` +
      `scoring ${String(wrong.length - gap).padStart(4)}`,
  );
}

rule("4. TOKENS THAT CAUSED THE MOST WRONG ANSWERS");
out("  Ranked by how many errors each carried. This is the fix list.\n");
for (const lang of IN_ROSTER) {
  const wrong = a.filter((r) => r.sample.lang === lang.code && r.outcome === "wrong");
  if (wrong.length < 10) continue;
  const ranked = rankTokens(wrong, ROSTER, (att) => att.forPredicted).slice(0, 8);
  if (ranked.length === 0) continue;
  out(`  true=${lang.code} (${String(wrong.length)} errors)`);
  for (const { token, count, examples } of ranked) {
    out(
      `      ${JSON.stringify(token).padEnd(14)} ${String(count).padStart(4)}×   ` +
        `e.g. ${examples[0] ?? ""}`,
    );
  }
}

rule("5. ABSTENTIONS — tokens cancelled by set-difference");
out("  The true language HAD these words, but a rival candidate lists them too,");
out("  so the difference cancelled them and the classifier abstained.\n");
const abstained = a.filter((r) => r.outcome === "abstained");
for (const { token, count } of rankTokens(abstained, ROSTER, (att) => att.cancelled).slice(0, 15)) {
  out(`      ${JSON.stringify(token).padEnd(14)} ${String(count).padStart(4)}×`);
}

rule("6. ALIEN-LETTER RATIO — calibrating an abstention rule");
out("  Fraction of a sample's letters present in NO scoped candidate's alphabet.");
out("  langtell discards these letters; counting them as evidence AGAINST the");
out("  roster is the cheapest available fix for out-of-roster rejection.\n");
out("  Distribution per group (p50 / p90 / p99):");
const groups: [string, Row[]][] = [
  ["in-roster, correct", a.filter((r) => r.outcome === "correct")],
  ["in-roster, wrong", a.filter((r) => r.outcome === "wrong")],
  ["out-of-roster, lone scope", b.filter((r) => r.scope === "lone")],
  ["out-of-roster, contested", b.filter((r) => r.scope === "contested")],
];
for (const [label, rows] of groups) {
  const vals = rows.map((r) => r.alienRatio);
  out(
    `    ${label.padEnd(28)} ${pct(quantile(vals, 0.5)).padStart(7)} ` +
      `${pct(quantile(vals, 0.9)).padStart(7)} ${pct(quantile(vals, 0.99)).padStart(7)}   n=${String(rows.length)}`,
  );
}
out("\n  Sweep — what a threshold rule would cost and buy:");
out("    threshold   out-of-roster rejected   in-roster lost");
const inRosterCorrect = a.filter((r) => r.outcome === "correct");
const outRows = b.filter((r) => r.scope !== "none");
for (const t of [0.02, 0.04, 0.06, 0.08, 0.1, 0.15, 0.2]) {
  const rejected = outRows.filter((r) => r.alienRatio >= t).length;
  const lost = inRosterCorrect.filter((r) => r.alienRatio >= t).length;
  out(
    `      >=${(t * 100).toFixed(0).padStart(2)}%     ` +
      `${String(rejected).padStart(5)} / ${String(outRows.length)} (${pct(rejected / outRows.length)})   ` +
      `${String(lost).padStart(5)} / ${String(inRosterCorrect.length)} (${pct(lost / inRosterCorrect.length)})`,
  );
}
