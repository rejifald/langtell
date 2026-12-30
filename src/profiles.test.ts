import { describe, expect, it } from "vitest";
import {
  PROFILED_CODES,
  PROFILES,
  bg,
  getProfiles,
  hasProfile,
  kk,
  mk,
  ru,
  sr,
  uk,
} from "./profiles.js";

describe("PROFILES registry", () => {
  it("ships uk, ru, be, bg, en, sr, mk, kk", () => {
    expect(Object.keys(PROFILES).sort()).toEqual(["be", "bg", "en", "kk", "mk", "ru", "sr", "uk"]);
  });

  it("each profile carries an alphabet and an iso6393 code", () => {
    for (const p of Object.values(PROFILES)) {
      expect(p.alphabet.length).toBeGreaterThan(0);
      expect(p.iso6393).toBeTruthy();
    }
  });

  it("the Cyrillic profiles carry their distinctive letters", () => {
    expect(uk.alphabet).toContain("і");
    expect(ru.alphabet).toContain("ы");
    expect(bg.alphabet).toContain("ъ");
    expect(bg.alphabet).not.toContain("ы"); // bg has no ы
  });

  it("the Cyrillic-sibling profiles carry their canonical alphabets and distinctives", () => {
    // Lengths are the canonical letter counts.
    expect(sr.alphabet.length).toBe(30);
    expect(mk.alphabet.length).toBe(31);
    expect(kk.alphabet.length).toBe(42);
    // Serbian: ђ ћ (sr-only) + ј љ њ џ (shared with mk).
    for (const ch of "ђћјљњџ") expect(sr.alphabet).toContain(ch);
    expect(sr.alphabet).not.toContain("ы"); // no Russian letters
    expect(sr.alphabet).not.toContain("ъ");
    // Macedonian: ѓ ќ ѕ (mk-only) + ј љ њ џ; no Serbian ђ ћ.
    for (const ch of "ѓќѕјљњџ") expect(mk.alphabet).toContain(ch);
    expect(mk.alphabet).not.toContain("ђ");
    expect(mk.alphabet).not.toContain("ћ");
    // Kazakh: the distinctive Turkic set.
    for (const ch of "әғқңөұүһі") expect(kk.alphabet).toContain(ch);
  });

  it("iso6393 codes for the new profiles are srp / mkd / kaz", () => {
    expect(sr.iso6393).toBe("srp");
    expect(mk.iso6393).toBe("mkd");
    expect(kk.iso6393).toBe("kaz");
  });

  it("ships non-empty frequent lists for the corpus-backed languages", () => {
    expect((uk.words?.frequent ?? []).length).toBeGreaterThan(100);
    expect((ru.words?.frequent ?? []).length).toBeGreaterThan(100);
    // mk is corpus-backed too; sr/kk are thinner (hand-curated / small corpus)
    // but must still be non-empty.
    expect((mk.words?.frequent ?? []).length).toBeGreaterThan(100);
    expect((sr.words?.frequent ?? []).length).toBeGreaterThan(0);
    expect((kk.words?.frequent ?? []).length).toBeGreaterThan(0);
  });

  it("every new profile's function words are spelt in its own alphabet", () => {
    for (const p of [sr, mk, kk]) {
      const letters = new Set(p.alphabet);
      for (const w of p.words?.function ?? []) {
        for (const ch of w) expect(letters.has(ch)).toBe(true);
      }
    }
  });
});

describe("endings", () => {
  // Read off a hunspell dictionary of each language with its forms expanded
  // (dictionary-be 1.0.0, -bg 2.0.0, -sr 4.0.0, -mk 2.0.0; taem/hunspell-kk for
  // Kazakh, entries only), as the number of words of four letters or more:
  //
  //        -ая    -яя  -ое  -ие   -ой   -ция  -ость
  //   be   21533  91   587  0     1055  0     0      «новая», «сіняя», «другое», «такой»
  //   bg   197    12   6    1363  123   699   0      «желая», «влияя», «някое», «здание», «някой», «станция»
  //   sr   0      0    10   6     0     0     0      only names and borrowed words
  //   mk   0      0    26   702   0     0     0      «некое», «издание»
  //   kk   12     0    1    11    45    179   1      «шалкая», «дүние», «абырой», «операция»
  //
  // `uk` uses none by construction: `endings.dictionary.test.ts` is the gate.
  it.each([
    ["uk", []],
    ["ru", ["ая", "яя", "ое", "ие", "ой", "ция", "ость"]],
    ["be", ["ая", "яя", "ое", "ой"]],
    ["bg", ["ая", "яя", "ое", "ие", "ой", "ция"]],
    ["sr", []],
    ["mk", ["ое", "ие"]],
    ["kk", ["ая", "ие", "ой", "ция"]],
  ])("%s states the endings it uses", (code, expected) => {
    expect(PROFILES[code]?.endings?.map(({ ending }) => ending)).toEqual(expected);
  });

  it("is stated by every Cyrillic profile, even when it uses none", () => {
    for (const profile of Object.values(PROFILES)) {
      if (/\p{Script=Cyrillic}/u.test(profile.alphabet)) expect(profile.endings).toBeDefined();
    }
  });
});

describe("getProfiles", () => {
  it("resolves known codes and skips unknown ones", () => {
    expect(getProfiles(["uk", "ru"]).map((p) => p.code)).toEqual(["uk", "ru"]);
    expect(getProfiles(["uk", "zz"]).map((p) => p.code)).toEqual(["uk"]);
  });
});

describe("PROFILED_CODES / hasProfile", () => {
  it("PROFILED_CODES lists exactly the shipped codes", () => {
    expect([...PROFILED_CODES].sort()).toEqual(["be", "bg", "en", "kk", "mk", "ru", "sr", "uk"]);
  });

  it("hasProfile is true for shipped codes, false otherwise", () => {
    expect(hasProfile("uk")).toBe(true);
    expect(hasProfile("en")).toBe(true);
    expect(hasProfile("zz")).toBe(false);
  });

  it("hasProfile is not fooled by inherited Object.prototype names", () => {
    expect(hasProfile("toString")).toBe(false);
    expect(hasProfile("constructor")).toBe(false);
  });

  it("every PROFILED_CODES entry resolves via hasProfile and getProfiles", () => {
    for (const code of PROFILED_CODES) expect(hasProfile(code)).toBe(true);
    expect(getProfiles(PROFILED_CODES).map((p) => p.code)).toEqual([...PROFILED_CODES]);
  });
});

describe("every profile can spell its own word lists", () => {
  // A word its own language cannot write is never evidence FOR that language,
  // and it is worse than dead weight: `tally` cancels a word two candidates
  // both list, so a Russian word sitting in the Ukrainian list quietly disarms
  // the same word in Russian's. The uk generated list arrived from
  // OpenSubtitles with 23 of them (`это`, `который`, …) — Russian subtitle
  // lines inside the Ukrainian content set. This is the guard for the next
  // corpus refresh.
  for (const [code, profile] of Object.entries(PROFILES)) {
    const own = new Set(profile.alphabet + (profile.marks ?? ""));
    for (const tier of ["function", "frequent"] as const) {
      it(`${code}.words.${tier}`, () => {
        const offenders = (profile.words?.[tier] ?? []).filter((word) =>
          [...word].some((ch) => !own.has(ch)),
        );
        expect(offenders).toEqual([]);
      });
    }
  }
});
