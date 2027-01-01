/**
 * Scoring: three tracks over one corpus.
 *
 * They are separate tracks rather than one number because they ask different
 * questions and a blended figure would let a good result on one hide a bad
 * result on another.
 *
 *   A — in-roster discrimination. "Given that the answer IS one of the eight,
 *       which one?" This is the headline accuracy.
 *   B — out-of-roster rejection. "The answer is none of the eight — do you say
 *       so?" Correct answer is always `unknown`. Stratified by how many
 *       candidates survive script scoping, because the three cases have
 *       different difficulty and different fixes.
 *   C — pairwise confusability. Distinctiveness is roster-relative, so the pair
 *       is the real unit; an eight-way average hides which pairs are weak.
 */
import { readFile } from "node:fs/promises";
import type { Engine } from "./engines.ts";
import { ROSTER, alienRatio, scopedCount } from "./engines.ts";
import { HARD_PAIRS, ROSTER_CODES } from "./roster.ts";
import { type Outcome, type Row, type Sample, lengthBucket, scopeStratum } from "./types.ts";
import { getProfiles } from "../../dist/profiles.js";

export async function loadCorpus(path = "bench/corpus/tatoeba.jsonl"): Promise<Sample[]> {
  const text = await readFile(path, "utf8");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Sample);
}

const ROSTER_SET = new Set(ROSTER_CODES);
export const isInRoster = (sample: Sample) => ROSTER_SET.has(sample.lang);

function scoreOne(
  engine: Engine,
  sample: Sample,
  candidates: typeof ROSTER,
  /** The correct answer: a language code for track A/C, `"unknown"` for track B. */
  expected: string,
): Row {
  const verdict = engine.run(sample.text, candidates);
  const outcome: Outcome =
    verdict.language === "unknown"
      ? expected === "unknown"
        ? "correct"
        : "abstained"
      : verdict.language === expected
        ? "correct"
        : "wrong";
  return {
    sample,
    predicted: verdict.language,
    outcome,
    margin: verdict.margin,
    rung: verdict.rung,
    discriminating: verdict.discriminating,
    bucket: lengthBucket(sample.letters),
    scope: scopeStratum(scopedCount(sample.text, candidates)),
    alienRatio: alienRatio(sample.text, candidates),
  };
}

/** Track A — the answer is one of the eight; name it. */
export function trackA(engine: Engine, corpus: readonly Sample[]): Row[] {
  return corpus.filter(isInRoster).map((s) => scoreOne(engine, s, ROSTER, s.lang));
}

/** Track B — the answer is none of the eight; say `unknown`.
 *  Per the project decision: any named language here is a failure, because the
 *  goal is to abstain rather than answer confidently and wrongly. */
export function trackB(engine: Engine, corpus: readonly Sample[]): Row[] {
  return corpus.filter((s) => !isInRoster(s)).map((s) => scoreOne(engine, s, ROSTER, "unknown"));
}

export interface PairResult {
  readonly pair: readonly [string, string];
  readonly rows: readonly Row[];
}

/** Track C — two-language rosters, where distinctiveness is at its sharpest and
 *  its most fragile. */
export function trackC(engine: Engine, corpus: readonly Sample[]): PairResult[] {
  return HARD_PAIRS.map((pair) => {
    const candidates = getProfiles([...pair]);
    const rows = corpus
      .filter((s) => s.lang === pair[0] || s.lang === pair[1])
      .map((s) => scoreOne(engine, s, candidates, s.lang));
    return { pair, rows };
  });
}

export interface Tally {
  readonly n: number;
  readonly correct: number;
  readonly wrong: number;
  readonly abstained: number;
  /** Correct / n. Counts an abstention as not-correct — for track A it is a
   *  miss, for track B abstaining IS the correct answer and lands in `correct`. */
  readonly accuracy: number;
}

export function tally(rows: readonly Row[]): Tally {
  const correct = rows.filter((r) => r.outcome === "correct").length;
  const wrong = rows.filter((r) => r.outcome === "wrong").length;
  const abstained = rows.filter((r) => r.outcome === "abstained").length;
  return {
    n: rows.length,
    correct,
    wrong,
    abstained,
    accuracy: rows.length === 0 ? 0 : correct / rows.length,
  };
}

export function groupBy<K extends string>(
  rows: readonly Row[],
  key: (row: Row) => K,
): Map<K, Row[]> {
  const out = new Map<K, Row[]>();
  for (const row of rows) {
    const k = key(row);
    const bucket = out.get(k);
    if (bucket) bucket.push(row);
    else out.set(k, [row]);
  }
  return out;
}
