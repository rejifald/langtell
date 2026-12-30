/**
 * The dictionary gate for rung 2c's endings: an ending ships only if every word
 * a full Ukrainian dictionary forms with it is on that ending's exception list.
 * How the dictionary is read: `src/fixtures/ukrainian.ts`.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { visitUkrainianForms, wordsOf } from "./fixtures/ukrainian.js";
import { ENDING_MIN_LETTERS } from "./internal/classify.js";
import * as admitted from "./internal/endings.js";

/** Inflected forms no entry holds: the proof that rules were expanded. */
const INFLECTED = ["трамвая", "героєм", "шкіряного", "новою", "чистих", "станцію", "мужніх"];

/** Endings that look Russian and are not admitted. They show the gate can fail. */
const REJECTED = ["ого", "ка", "ки"];

describe("the dictionary gate", () => {
  const endings = Object.values(admitted);
  const collisions = new Map<string, Set<string>>();
  const seen = new Set<string>();
  let forms = 0;

  beforeAll(() => {
    const watched = [...endings.map(({ ending }) => ending), ...REJECTED];
    for (const ending of watched) collisions.set(ending, new Set());
    const inflected = new Set(INFLECTED);
    visitUkrainianForms((form) => {
      forms += 1;
      for (const word of wordsOf(form)) {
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
