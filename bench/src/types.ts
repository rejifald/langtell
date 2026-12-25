/** Shared shapes for the benchmark corpus and its verdict rows. */

/** One frozen corpus sample. Written by `fetch.ts`, read by `run.ts`. */
export interface Sample {
  /** Stable id, source-prefixed: `tatoeba:ukr:8123`. Survives re-fetches. */
  readonly id: string;
  readonly text: string;
  /** Ground-truth BCP-47 code. */
  readonly lang: string;
  readonly source: string;
  /** Letter count (not code units) — the length bucket is derived from it. */
  readonly letters: number;
}

/** Length buckets. langtell exists for the short end; a blended number over all
 *  three would hide the regime it actually claims. Boundaries are letter counts,
 *  chosen to match the shapes langtell is pitched at:
 *   - `title`  — card titles, headlines, nav labels: the target regime.
 *   - `short`  — one full sentence: where franc starts to have something to chew.
 *   - `long`   — paragraph: where a trigram detector should already win. */
export type LengthBucket = "title" | "short" | "long";

export function lengthBucket(letters: number): LengthBucket {
  if (letters < 40) return "title";
  if (letters < 90) return "short";
  return "long";
}

/** How many roster candidates survived langtell's dominant-script filter for a
 *  given sample. This is the stratum that matters for out-of-roster rejection:
 *  the three cases have completely different difficulty and completely
 *  different fixes, so averaging them produces a meaningless number.
 *   - `none`   — no candidate shares the text's script. Rejection is free.
 *   - `lone`   — exactly one candidate in that script; it wins by elimination
 *                and langtell flags `discriminating: false`.
 *   - `contested` — two or more; langtell believes it discriminated, so a wrong
 *                answer here carries no warning flag at all. */
export type ScopeStratum = "none" | "lone" | "contested";

export function scopeStratum(scopedCount: number): ScopeStratum {
  if (scopedCount === 0) return "none";
  if (scopedCount === 1) return "lone";
  return "contested";
}

/** Three-way outcome. Abstaining is a distinct outcome from being wrong: for
 *  langtell's consumers `unknown` means "take no action", which is safe, while a
 *  confident wrong answer causes the harm. Collapsing them into one accuracy
 *  figure prices them identically and hides the tradeoff being tuned. */
export type Outcome = "correct" | "wrong" | "abstained";

/** One scored sample: everything the report and the failure miner need. */
export interface Row {
  readonly sample: Sample;
  readonly predicted: string;
  readonly outcome: Outcome;
  readonly margin: number;
  readonly rung: 1 | "2a" | "2b" | 3 | null;
  readonly discriminating: boolean;
  readonly bucket: LengthBucket;
  readonly scope: ScopeStratum;
  /** Fraction of the sample's letters present in no scoped candidate's
   *  alphabet. The signal langtell currently discards — recorded so the
   *  abstention threshold can be calibrated from data rather than guessed. */
  readonly alienRatio: number;
}
