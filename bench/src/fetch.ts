/**
 * Corpus fetcher — a MANUAL step, never run by CI.
 *
 * Pulls each language, samples it deterministically, and writes a frozen slice
 * plus a manifest recording exactly where every row came from. The slice is
 * committed and scored offline. This split is the whole point: numbers from a
 * corpus fetched at run time cannot be reproduced. Re-fetching
 * here is a deliberate, reviewable change that shows the corpus diff and the
 * score diff in the same pull request.
 *
 *   node --experimental-strip-types bench/src/fetch.ts
 */
import { writeFile } from "node:fs/promises";
import { IN_ROSTER, OUT_OF_ROSTER, type Lang } from "./roster.ts";
import { fetchLanguage, type FetchedLang } from "./tatoeba.ts";
import type { Sample } from "./types.ts";

/** In-roster languages carry the headline accuracy, so they get more rows.
 *  Out-of-roster languages only need to establish a rejection rate. */
const WANT_IN_ROSTER = 300;
const WANT_OUT_OF_ROSTER = 150;
const CONCURRENCY = 4;

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array<R | null>(items.length).fill(null);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor++;
      const item = items[index];
      if (item === undefined) return;
      try {
        out[index] = await fn(item);
      } catch (err) {
        process.stderr.write(`  ! ${String(err)}\n`);
      }
    }
  });
  await Promise.all(workers);
  return out;
}

const targets: readonly { lang: Lang; want: number }[] = [
  ...IN_ROSTER.map((lang) => ({ lang, want: WANT_IN_ROSTER })),
  ...OUT_OF_ROSTER.map((lang) => ({ lang, want: WANT_OUT_OF_ROSTER })),
];

process.stdout.write(`fetching ${String(targets.length)} languages from Tatoeba\n`);

const results = (
  await mapLimit(targets, CONCURRENCY, async ({ lang, want }) => {
    const fetched = await fetchLanguage(lang, want);
    process.stdout.write(
      `  ${lang.iso3.padEnd(4)} ${lang.name.padEnd(12)} ` +
        `${String(fetched.samples.length).padStart(4)} sampled ` +
        `of ${String(fetched.provenance.eligibleRows).padStart(7)} eligible\n`,
    );
    return fetched;
  })
).filter((r): r is FetchedLang => r !== null);

const samples: Sample[] = results.flatMap((r) => [...r.samples]);
const missing = targets
  .filter(({ lang }) => !results.some((r) => r.lang.iso3 === lang.iso3))
  .map(({ lang }) => lang.iso3);

const rosterCodes = new Set(IN_ROSTER.map((l) => l.code));
const manifest = {
  generator: "bench/src/fetch.ts",
  note: "Frozen slice. Re-generate deliberately; commit the diff alongside the score diff.",
  sampling: {
    strategy: "bucket-stratified (title/short/long), seeded per language, exact-text deduped",
    wantInRoster: WANT_IN_ROSTER,
    wantOutOfRoster: WANT_OUT_OF_ROSTER,
    eligibility: "8-400 letters, >=50% letters, no URLs",
  },
  totals: {
    languages: results.length,
    samples: samples.length,
    inRoster: samples.filter((s) => rosterCodes.has(s.lang)).length,
    outOfRoster: samples.filter((s) => !rosterCodes.has(s.lang)).length,
  },
  missing,
  sources: Object.fromEntries(
    results.map((r) => [
      r.lang.code,
      { name: r.lang.name, iso3: r.lang.iso3, sampled: r.samples.length, ...r.provenance },
    ]),
  ),
};

// Sorted by id so the committed slice has a stable diff across re-fetches.
const ordered = [...samples].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
await writeFile(
  "bench/corpus/tatoeba.jsonl",
  ordered.map((s) => JSON.stringify(s)).join("\n") + "\n",
);
await writeFile("bench/corpus/manifest.json", JSON.stringify(manifest, null, 2) + "\n");

process.stdout.write(
  `\nwrote ${String(samples.length)} samples across ${String(results.length)} languages\n` +
    (missing.length ? `missing: ${missing.join(", ")}\n` : ""),
);
