/**
 * Failure mining — the part that turns a score into an edit.
 *
 * A benchmark says "72.1%". That is not actionable. This module answers the
 * next question: WHICH token decided each wrong answer, and which missing token
 * would have decided each abstention. Those two lists are the diff against
 * `src/profiles.ts`.
 *
 * The set-difference logic below mirrors the classifier's: a signal counts for
 * language X iff it is in X's profile and in no other scoped candidate's. It is
 * recomputed here rather than read off the verdict because `SnippetVerdict`
 * reports which rung fired, not which token made it fire.
 */
import { scopeCandidates } from "../../dist/classify.js";
import type { LanguageProfile } from "../../dist/index.js";
import type { Row } from "./types.ts";

const WORD = /[\p{L}’']+/gu;

export function tokens(text: string): string[] {
  return text.toLowerCase().match(WORD) ?? [];
}

/** Script of a string's majority letter, coarse enough to separate the cases
 *  that matter here (a digraphic language like Serbian writes in both). */
export function script(text: string): string {
  const counts = new Map<string, number>();
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    const name = /\p{Script=Cyrillic}/u.test(ch)
      ? "Cyrl"
      : /\p{Script=Latin}/u.test(ch)
        ? "Latn"
        : /\p{Script=Greek}/u.test(ch)
          ? "Grek"
          : "other";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  let best = "none";
  let max = 0;
  for (const [name, n] of counts) {
    if (n > max) {
      max = n;
      best = name;
    }
  }
  return best;
}

/** Signals distinctive to `target` relative to `scoped` — the same
 *  set-difference the classifier applies, at all three granularities. */
export function distinctive(
  target: LanguageProfile,
  scoped: readonly LanguageProfile[],
): { chars: Set<string>; fn: Set<string>; freq: Set<string> } {
  const others = scoped.filter((p) => p.code !== target.code);
  const otherChars = new Set(others.flatMap((p) => [...p.alphabet, ...(p.marks ?? "")]));
  const otherFn = new Set(others.flatMap((p) => p.words?.function ?? []));
  const otherFreq = new Set(others.flatMap((p) => p.words?.frequent ?? []));
  return {
    chars: new Set([...target.alphabet, ...(target.marks ?? "")].filter((c) => !otherChars.has(c))),
    fn: new Set((target.words?.function ?? []).filter((w) => !otherFn.has(w))),
    freq: new Set((target.words?.frequent ?? []).filter((w) => !otherFreq.has(w))),
  };
}

export interface Attribution {
  /** Tokens/chars that carried the (wrong) winning verdict. */
  readonly forPredicted: readonly string[];
  /** Evidence the true language had in the text but that lost. Empty means the
   *  true language had nothing to say — a profile gap, not a scoring bug. */
  readonly forTruth: readonly string[];
  /** For abstentions: tokens present in the text that are in the TRUE
   *  language's profile but are shared with another candidate, so
   *  set-difference cancelled them. These are the near-misses. */
  readonly cancelled: readonly string[];
}

export function attribute(row: Row, candidates: readonly LanguageProfile[]): Attribution {
  const scoped = scopeCandidates(row.sample.text, candidates);
  const byCode = new Map(scoped.map((p) => [p.code, p]));
  const predicted = byCode.get(row.predicted);
  const truth = byCode.get(row.sample.lang);
  const toks = new Set(tokens(row.sample.text));
  const chars = new Set(row.sample.text.toLowerCase());

  const hits = (p: LanguageProfile | undefined): string[] => {
    if (!p) return [];
    const d = distinctive(p, scoped);
    return [
      ...[...d.chars].filter((c) => chars.has(c)),
      ...[...d.fn].filter((w) => toks.has(w)),
      ...[...d.freq].filter((w) => toks.has(w)),
    ];
  };

  const cancelled: string[] = [];
  if (truth) {
    const own = new Set([...(truth.words?.function ?? []), ...(truth.words?.frequent ?? [])]);
    const shared = new Set(
      scoped
        .filter((p) => p.code !== truth.code)
        .flatMap((p) => [...(p.words?.function ?? []), ...(p.words?.frequent ?? [])]),
    );
    for (const t of toks) if (own.has(t) && shared.has(t)) cancelled.push(t);
  }

  return { forPredicted: hits(predicted), forTruth: hits(truth), cancelled };
}

/** Rank by how many errors each token caused — the delete/fix list. */
export function rankTokens(
  rows: readonly Row[],
  candidates: readonly LanguageProfile[],
  pick: (a: Attribution) => readonly string[],
): { token: string; count: number; examples: string[] }[] {
  const tally = new Map<string, { count: number; examples: string[] }>();
  for (const row of rows) {
    for (const token of new Set(pick(attribute(row, candidates)))) {
      const entry = tally.get(token) ?? { count: 0, examples: [] };
      entry.count++;
      if (entry.examples.length < 2) entry.examples.push(row.sample.text.slice(0, 60));
      tally.set(token, entry);
    }
  }
  return [...tally].map(([token, v]) => ({ token, ...v })).sort((a, b) => b.count - a.count);
}

/** Percentile helper for the alien-ratio calibration table. */
export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
  return sorted[idx] ?? 0;
}
