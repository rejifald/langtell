/**
 * The detectors under test, behind one interface so every configuration is
 * scored over the identical corpus, roster and strata.
 *
 * A single engine's accuracy is uninterpretable on its own — you cannot tell
 * "langtell is weak here" from "this slice is hard" without something to
 * compare against. franc is the reference point because it is what a caller
 * would otherwise reach for, and because langtell's own README positions
 * against it.
 */
import { franc } from "franc";
import { classifyBySnippet, scopeCandidates } from "../../dist/classify.js";
import { compile } from "../../dist/index.js";
import { createFrancEngine } from "../../dist/franc.js";
import { getProfiles } from "../../dist/profiles.js";
import type { LanguageProfile } from "../../dist/index.js";
import { ROSTER_CODES } from "./roster.ts";

export const ROSTER: readonly LanguageProfile[] = getProfiles([...ROSTER_CODES]);

/** What every engine reports, normalized. `language` is `"unknown"` for an
 *  abstention; `margin`/`rung`/`discriminating` are populated only by the
 *  classify ladder, which is the only engine that exposes them. */
export interface Verdict {
  readonly language: string;
  readonly margin: number;
  readonly rung: 1 | "2a" | "2b" | 3 | null;
  readonly discriminating: boolean;
}

export interface Engine {
  readonly id: string;
  readonly note: string;
  /** `candidates` is the roster for this call — track C narrows it to a pair. */
  run(text: string, candidates: readonly LanguageProfile[]): Verdict;
}

const ABSTAIN: Verdict = { language: "unknown", margin: 0, rung: null, discriminating: false };

/** ISO 639-3 → BCP-47, built from the roster so franc's answers land in the
 *  same code space as everyone else's. */
const ISO3_TO_CODE = new Map(
  ROSTER.flatMap((p) => (p.iso6393 ? [[p.iso6393, p.code] as const] : [])),
);

export const classifyEngine: Engine = {
  id: "classify",
  note: "langtell/classify — the rung ladder alone (rungs 1/2a/2b; no rung-3 resolver injected)",
  run: (text, candidates) => {
    const v = classifyBySnippet(text, candidates);
    return {
      language: v.language,
      margin: v.margin,
      rung: v.rung,
      discriminating: v.discriminating,
    };
  },
};

/** langtell's headline API: the fuser over every built-in producer, with the
 *  franc engine registered. Text-only here — the corpus is bare sentences, so
 *  the html/header/node-lang producers have nothing to contribute. That is a
 *  real limit of this corpus and is stated in bench/README.md. */
export const compileEngine: Engine = (() => {
  /** compile()'s return type is conditional on the engine tuple; with only sync
   *  engines registered it is synchronous. Narrowed once, here, rather than at
   *  every call site. */
  type SyncDetect = (input: { text: string }) => { language: string; confidence: number };
  const cache = new Map<string, SyncDetect>();
  const detectorFor = (candidates: readonly LanguageProfile[]): SyncDetect => {
    const key = candidates.map((c) => c.code).join(",");
    let detect = cache.get(key);
    if (!detect) {
      detect = compile({ candidates, engines: [createFrancEngine(candidates)] });
      cache.set(key, detect);
    }
    return detect;
  };
  return {
    id: "compile+franc",
    note: "langtell compile() — evidence fusion with the franc engine registered",
    run: (text, candidates) => {
      const result = detectorFor(candidates)({ text });
      if (result.language === "unknown" || result.confidence === 0) return ABSTAIN;
      return { language: result.language, margin: 0, rung: null, discriminating: true };
    },
  };
})();

/** Baseline: franc scoped to the roster, exactly as a caller would use it —
 *  `only: [candidate iso-639-3 codes]`. Open-set franc would be a different
 *  and unfair comparison, since langtell is closed-set by construction. */
export const francEngine: Engine = {
  id: "franc(scoped)",
  note: "franc restricted to the roster's ISO 639-3 codes — the incumbent baseline",
  run: (text, candidates) => {
    const only = candidates.flatMap((c) => (c.iso6393 ? [c.iso6393] : []));
    if (only.length < 2) return ABSTAIN;
    const iso3 = franc(text, { only });
    if (iso3 === "und") return ABSTAIN;
    const code = ISO3_TO_CODE.get(iso3);
    return code ? { language: code, margin: 0, rung: null, discriminating: true } : ABSTAIN;
  },
};

export const ENGINES: readonly Engine[] = [classifyEngine, compileEngine, francEngine];

/** How many candidates survive langtell's dominant-script filter — the stratum
 *  that decides how hard out-of-roster rejection is for this sample. */
export function scopedCount(text: string, candidates: readonly LanguageProfile[]): number {
  return scopeCandidates(text, candidates).length;
}

/**
 * Fraction of a sample's letters that appear in NO scoped candidate's alphabet.
 *
 * langtell derives evidence only from letters that match a candidate; letters
 * matching nothing are discarded rather than counted against the roster. That
 * is why Turkish comes back as English — 21% of its letters are foreign to
 * every candidate and none of that counts. Recorded per sample so the
 * abstention threshold can be set from the measured distribution instead of
 * being guessed.
 */
export function alienRatio(text: string, candidates: readonly LanguageProfile[]): number {
  const scoped = scopeCandidates(text, candidates);
  const pool = scoped.length > 0 ? scoped : candidates;
  const known = new Set<string>();
  for (const profile of pool) {
    for (const ch of profile.alphabet) known.add(ch);
    for (const ch of profile.marks ?? "") known.add(ch);
  }
  let letters = 0;
  let alien = 0;
  for (const ch of text.toLowerCase()) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    if (!known.has(ch)) alien++;
  }
  return letters === 0 ? 0 : alien / letters;
}
