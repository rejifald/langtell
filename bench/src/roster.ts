/**
 * Which languages the benchmark pulls, and why each one is in the list.
 *
 * The roster is langtell's eight profiled languages. Everything else is
 * out-of-roster, and the out-of-roster set is chosen deliberately: it has to
 * populate all three {@link ScopeStratum} cases, because they fail for
 * different reasons and are fixed by different means. A rejection set made only
 * of Chinese and Greek would score ~100% and teach nothing.
 */

/** Tatoeba ships ISO 639-3 per-language exports; langtell speaks BCP-47. */
export interface Lang {
  /** ISO 639-3 — the Tatoeba export directory name. */
  readonly iso3: string;
  /** BCP-47 — the ground-truth label, and what langtell returns. */
  readonly code: string;
  readonly name: string;
}

/** langtell's eight profiled languages: `PROFILED_CODES` as of 0.6.0. */
export const IN_ROSTER: readonly Lang[] = [
  { iso3: "ukr", code: "uk", name: "Ukrainian" },
  { iso3: "rus", code: "ru", name: "Russian" },
  { iso3: "bel", code: "be", name: "Belarusian" },
  { iso3: "bul", code: "bg", name: "Bulgarian" },
  { iso3: "eng", code: "en", name: "English" },
  { iso3: "srp", code: "sr", name: "Serbian" },
  { iso3: "mkd", code: "mk", name: "Macedonian" },
  { iso3: "kaz", code: "kk", name: "Kazakh" },
];

/**
 * Out-of-roster languages, grouped by the stratum each is meant to populate.
 * The correct verdict for every one of these is `unknown`.
 */
export const OUT_OF_ROSTER: readonly Lang[] = [
  // ── contested: Cyrillic, so several roster candidates survive script
  // scoping and langtell reports `discriminating: true`. A wrong answer here
  // carries no warning flag — the hardest and most damaging case.
  { iso3: "tat", code: "tt", name: "Tatar" },
  { iso3: "chv", code: "cv", name: "Chuvash" },
  { iso3: "bak", code: "ba", name: "Bashkir" },
  { iso3: "kir", code: "ky", name: "Kyrgyz" },
  { iso3: "mon", code: "mn", name: "Mongolian" },
  { iso3: "tgk", code: "tg", name: "Tajik" },
  { iso3: "sah", code: "sah", name: "Yakut" },

  // ── lone: Latin, and `en` is the roster's only Latin candidate, so it wins
  // by elimination. langtell flags `discriminating: false`; the question is
  // whether that flag is a reliable enough signal to act on.
  { iso3: "pol", code: "pl", name: "Polish" },
  { iso3: "ces", code: "cs", name: "Czech" },
  { iso3: "slk", code: "sk", name: "Slovak" },
  { iso3: "slv", code: "sl", name: "Slovenian" },
  { iso3: "hrv", code: "hr", name: "Croatian" },
  { iso3: "lit", code: "lt", name: "Lithuanian" },
  { iso3: "hun", code: "hu", name: "Hungarian" },
  { iso3: "ron", code: "ro", name: "Romanian" },
  { iso3: "tur", code: "tr", name: "Turkish" },
  { iso3: "deu", code: "de", name: "German" },
  { iso3: "nld", code: "nl", name: "Dutch" },
  { iso3: "spa", code: "es", name: "Spanish" },
  { iso3: "fra", code: "fr", name: "French" },
  { iso3: "ita", code: "it", name: "Italian" },
  { iso3: "por", code: "pt", name: "Portuguese" },
  { iso3: "fin", code: "fi", name: "Finnish" },
  { iso3: "est", code: "et", name: "Estonian" },

  // ── none: no roster candidate shares the script, so scoping alone should
  // reject. Included as the control: if these ever fail, something is broken
  // at a level no vocabulary edit will reach.
  { iso3: "ell", code: "el", name: "Greek" },
  { iso3: "heb", code: "he", name: "Hebrew" },
  { iso3: "ara", code: "ar", name: "Arabic" },
  { iso3: "hye", code: "hy", name: "Armenian" },
  { iso3: "kat", code: "ka", name: "Georgian" },
  { iso3: "jpn", code: "ja", name: "Japanese" },
  { iso3: "kor", code: "ko", name: "Korean" },
  { iso3: "cmn", code: "zh", name: "Mandarin" },
];

export const ALL_LANGS: readonly Lang[] = [...IN_ROSTER, ...OUT_OF_ROSTER];

/** BCP-47 codes langtell profiles — the roster passed to every classify call. */
export const ROSTER_CODES: readonly string[] = IN_ROSTER.map((l) => l.code);

/**
 * The pairs track C scores head-to-head with a two-language roster.
 *
 * Distinctiveness is computed relative to the roster, so the *pair* is the unit
 * that actually matters: `ы` separates ru from uk, and goes inert the moment be
 * joins the roster because Belarusian uses it too. An eight-way accuracy number
 * averages that effect into invisibility. These are the pairs where a shared
 * alphabet makes the separation genuinely hard.
 */
export const HARD_PAIRS: readonly (readonly [string, string])[] = [
  ["uk", "ru"],
  ["be", "ru"],
  ["uk", "be"],
  ["bg", "ru"],
  ["mk", "bg"],
  ["sr", "mk"],
  ["kk", "ru"],
];
