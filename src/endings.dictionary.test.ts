/**
 * The dictionary gate for rung 2c. An ending ships only if every word a full
 * Ukrainian dictionary forms with it is on that ending's exception list. A
 * curated word ships only if no Ukrainian form reads as it; there is no list of
 * exceptions for words.
 * How the dictionary is read: `src/fixtures/ukrainian.ts`.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { visitUkrainianForms, wordsOf } from "./fixtures/ukrainian.js";
import { ENDING_MIN_LETTERS } from "./internal/classify.js";
import { RU_CURATED } from "./internal/curated-words.js";
import * as admitted from "./internal/endings.js";
import { PROFILES } from "./profiles.js";

/** Inflected forms no entry holds: the proof that rules were expanded. */
const INFLECTED = ["трамвая", "героєм", "шкіряного", "новою", "чистих", "станцію", "мужніх"];

/** Endings that look Russian and are not admitted. They show the gate can fail. */
const REJECTED = ["ого", "ка", "ки"];

/** Russian words of such titles that are Ukrainian words too: as they are, as an
 *  inflected form, or typed without the apostrophe. */
const REFUSED = ["куртка", "стекло", "мясо", "память"];

/** Words left out by hand: see `src/internal/curated-words.ts`. */
const UKRAINIAN_TOO = ["корзина", "огорода", "похода", "нить", "кровать", "время"];
const SURZHYK = ["упаковка", "скидка", "коврик", "заказ", "мебель", "перчатки"];

describe("the dictionary gate", () => {
  const endings = Object.values(admitted);
  const collisions = new Map<string, Set<string>>();
  const seen = new Set<string>();
  const ukrainianWords = new Set<string>();
  let forms = 0;

  beforeAll(() => {
    const watched = [...endings.map(({ ending }) => ending), ...REJECTED];
    for (const ending of watched) collisions.set(ending, new Set());
    const inflected = new Set(INFLECTED);
    const picked = new Set([...RU_CURATED, ...REFUSED]);
    visitUkrainianForms((form) => {
      forms += 1;
      for (const word of wordsOf(form)) {
        if (picked.has(word)) ukrainianWords.add(word);
        if (word.length < ENDING_MIN_LETTERS) continue;
        if (inflected.has(word)) seen.add(word);
        for (const ending of watched) if (word.endsWith(ending)) collisions.get(ending)?.add(word);
      }
    });
  }, 60_000);

  it("reads inflected forms, not only entries", () => {
    expect(forms).toBeGreaterThan(3_000_000);
    expect([...seen].sort()).toEqual([...INFLECTED].sort());
  });

  it.each(endings)("-$ending: every Ukrainian word is an exception", ({ ending, exceptions }) => {
    const known = new Set(exceptions);
    const unlisted = [...(collisions.get(ending) ?? [])].filter((word) => !known.has(word));
    expect(unlisted).toEqual([]);
  });

  it.each(endings)("-$ending: every exception carries it", ({ ending, exceptions }) => {
    const wrong = exceptions.filter(
      (word) => !word.endsWith(ending) || word.length < ENDING_MIN_LETTERS,
    );
    expect(wrong).toEqual([]);
    expect(new Set(exceptions).size).toBe(exceptions.length);
  });

  it.each(REJECTED)("-%s is formed too freely to list", (ending) => {
    expect(collisions.get(ending)?.size).toBeGreaterThan(10_000);
  });

  it("no curated word is a Ukrainian word", () => {
    expect(RU_CURATED.filter((word) => ukrainianWords.has(word))).toEqual([]);
  });

  it.each(REFUSED)("«%s» would not be admitted", (word) => {
    expect(ukrainianWords.has(word)).toBe(true);
  });
});

describe("the curated words", () => {
  it("are single lowercase words, none listed twice", () => {
    expect(RU_CURATED.filter((word) => !/^[а-я]{2,}$/u.test(word))).toEqual([]);
    expect(new Set(RU_CURATED).size).toBe(RU_CURATED.length);
  });

  it("hold no word Ukrainian has too and no known surzhyk", () => {
    const leftOut = new Set([...UKRAINIAN_TOO, ...SURZHYK]);
    expect(RU_CURATED.filter((word) => leftOut.has(word))).toEqual([]);
  });

  it("hold Russian words that brands use too", () => {
    expect(RU_CURATED).toEqual(expect.arrayContaining(["здоровье", "медведь", "линия"]));
  });

  it("add only what the letters and the endings do not already decide", () => {
    const endings = Object.values(admitted).map(({ ending }) => ending);
    const idle = RU_CURATED.filter(
      (word) => /[ыэъё]/u.test(word) || endings.some((ending) => word.endsWith(ending)),
    );
    expect(idle).toEqual([]);
  });

  it("are stated by every Cyrillic profile, and Ukrainian has none", () => {
    const admittedWords = new Set(RU_CURATED);
    for (const { alphabet, words } of Object.values(PROFILES)) {
      if (!/\p{Script=Cyrillic}/u.test(alphabet)) continue;
      expect(words?.curated).toBeDefined();
      expect(words?.curated?.filter((word) => !admittedWords.has(word))).toEqual([]);
    }
    expect(PROFILES["uk"]?.words?.curated).toEqual([]);
    expect(PROFILES["ru"]?.words?.curated).toEqual(RU_CURATED);
  });
});

describe("the dictionary stays out of the package", () => {
  it("is a devDependency, and only the build output is published", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, unknown>;
    expect(manifest["devDependencies"]).toHaveProperty("dictionary-uk");
    expect(manifest["dependencies"] ?? {}).not.toHaveProperty("dictionary-uk");
    expect(manifest["peerDependencies"]).not.toHaveProperty("dictionary-uk");
    expect(manifest["files"]).toEqual(["dist"]);
  });
});
