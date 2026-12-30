/**
 * The dictionary gate for rung 2c's endings: an ending ships only if every word
 * a full Ukrainian dictionary forms with it is on that ending's exception list.
 *
 * The dictionary is `dictionary-uk` 4.0.0 (hunspell, 334,979 entries). Its
 * licence is GPL-3.0, so it is a devDependency that only this file reads: no data
 * file of it is copied here, and the last test below keeps it out of the package.
 *
 * Entries alone would prove nothing, because «трамвая» and «героя» are inflected
 * forms: the dictionary holds them as an entry plus affix rules. The rules are
 * expanded here. This dictionary's affix file needs only the plain part of the
 * format (one-character flags, suffix rules, no chained suffixes and no
 * compounding), and `expandForms` throws on any directive it does not know, so a
 * new version that needs more fails loudly instead of checking less.
 */
import { readFileSync } from "node:fs";
import dictionary from "dictionary-uk";
import { beforeAll, describe, expect, it } from "vitest";
import { ENDING_MIN_LETTERS } from "./internal/classify.js";
import * as admitted from "./internal/endings.js";

interface SuffixRule {
  strip: string;
  add: string;
  when: RegExp;
}

/** Directives that say how to suggest or tokenize, not which words exist. */
const HARMLESS = new Set(["SET", "TRY", "MAP", "WORDCHARS", "BREAK", "IGNORE", "ICONV"]);

function suffixRules(affix: string): Map<string, SuffixRule[]> {
  const rules = new Map<string, SuffixRule[]>();
  for (const line of affix.split("\n")) {
    const [directive = "", flag = "", strip = "", add = "", condition] = line.trim().split(/\s+/u);
    if (directive === "" || HARMLESS.has(directive)) continue;
    if (directive !== "SFX") throw new Error(`Unknown affix directive: ${line}`);
    if (condition === undefined) continue; // the header of a rule group
    if (flag.length !== 1 || add.includes("/")) throw new Error(`Unknown suffix rule: ${line}`);
    const group = rules.get(flag) ?? [];
    group.push({
      strip: strip === "0" ? "" : strip,
      add: add === "0" ? "" : add,
      when: new RegExp(`(?:${condition})$`, "u"),
    });
    rules.set(flag, group);
  }
  return rules;
}

/** Every form of every entry, visited one at a time: there are over 3 million. */
function expandForms(affix: string, entries: string, visit: (form: string) => void): void {
  const rules = suffixRules(affix);
  for (const entry of entries.split("\n").slice(1)) {
    const [word = "", flags = ""] = entry.trim().split("/");
    if (word === "") continue;
    visit(word);
    for (const flag of flags) {
      const group = rules.get(flag);
      if (!group) throw new Error(`Unknown flag ${flag} on ${word}`);
      for (const { strip, add, when } of group) {
        if (when.test(word)) visit(word.slice(0, word.length - strip.length) + add);
      }
    }
  }
}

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
    expandForms(dictionary.aff.toString(), dictionary.dic.toString(), (form) => {
      forms += 1;
      // The classifier reads runs of letters, so «казна-чия» is two words here too.
      for (const word of form.toLowerCase().match(/\p{L}+/gu) ?? []) {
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
