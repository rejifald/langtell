/**
 * Benchmark entry point. Scores every engine over the frozen corpus and prints
 * the three tracks, each broken down by the strata that matter.
 *
 *   node --experimental-strip-types bench/src/run.ts
 */
import { ENGINES } from "./engines.ts";
import { type Tally, groupBy, loadCorpus, tally, trackA, trackB, trackC } from "./score.ts";
import { lengthBucket } from "./types.ts";
import { IN_ROSTER, OUT_OF_ROSTER } from "./roster.ts";

const pct = (n: number) => (n * 100).toFixed(1).padStart(5) + "%";
const out = (s: string) => process.stdout.write(s + "\n");
const rule = (title: string) => out(`\n${"─".repeat(78)}\n${title}\n${"─".repeat(78)}`);

function line(label: string, t: Tally): string {
  return (
    `  ${label.padEnd(24)} ${pct(t.accuracy)}  ` +
    `n=${String(t.n).padStart(5)}  ` +
    `wrong=${String(t.wrong).padStart(4)}  abstained=${String(t.abstained).padStart(4)}`
  );
}

const corpus = await loadCorpus();
const NAME = new Map([...IN_ROSTER, ...OUT_OF_ROSTER].map((l) => [l.code, l.name]));

rule("CORPUS");
out(
  `  ${String(corpus.length)} samples, ${String(new Set(corpus.map((s) => s.lang)).size)} languages`,
);
for (const bucket of ["title", "short", "long"] as const) {
  const n = corpus.filter((s) => lengthBucket(s.letters) === bucket).length;
  out(`  ${bucket.padEnd(24)} ${String(n).padStart(5)}`);
}

for (const engine of ENGINES) {
  rule(`ENGINE: ${engine.id}`);
  out(`  ${engine.note}\n`);

  const a = trackA(engine, corpus);
  out("  TRACK A — in-roster discrimination (answer is one of the 8; name it)");
  out(line("overall", tally(a)));
  for (const [bucket, rows] of [...groupBy(a, (r) => r.bucket)].sort()) {
    out(line(`  by length: ${bucket}`, tally(rows)));
  }
  const perLang = [...groupBy(a, (r) => r.sample.lang)]
    .map(([code, rows]) => ({ code, t: tally(rows) }))
    .sort((x, y) => x.t.accuracy - y.t.accuracy);
  for (const { code, t } of perLang) out(line(`  ${code} ${NAME.get(code) ?? ""}`, t));

  const b = trackB(engine, corpus);
  out("\n  TRACK B — out-of-roster rejection (answer is none of the 8; say unknown)");
  out(line("overall", tally(b)));
  for (const stratum of ["none", "lone", "contested"] as const) {
    const rows = b.filter((r) => r.scope === stratum);
    if (rows.length) out(line(`  scope: ${stratum}`, tally(rows)));
  }
  const worst = [...groupBy(b, (r) => r.sample.lang)]
    .map(([code, rows]) => ({ code, t: tally(rows), rows }))
    .filter((x) => x.t.wrong > 0)
    .sort((x, y) => y.t.wrong - x.t.wrong)
    .slice(0, 12);
  if (worst.length) {
    out("  worst offenders (most confident wrong answers):");
    for (const { code, t, rows } of worst) {
      const votes = groupBy(
        rows.filter((r) => r.outcome === "wrong"),
        (r) => r.predicted,
      );
      const top = [...votes].sort((x, y) => y[1].length - x[1].length).slice(0, 3);
      const as = top.map(([lang, rs]) => `${lang}×${String(rs.length)}`).join(" ");
      out(line(`  ${code} ${NAME.get(code) ?? ""}`, t) + `   → ${as}`);
    }
  }

  out("\n  TRACK C — pairwise confusability (2-language roster)");
  for (const { pair, rows } of trackC(engine, corpus)) {
    out(line(`  ${pair[0]} vs ${pair[1]}`, tally(rows)));
  }
}
