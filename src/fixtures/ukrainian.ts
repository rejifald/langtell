/**
 * The Ukrainian dictionary, read with its inflected forms, for the tests that
 * gate word data and for `scripts/generate-uk-frequent.mjs`.
 *
 * The dictionary is `dictionary-uk` 4.0.0 (hunspell, 334,979 entries). Its
 * licence is GPL-3.0, so it is a devDependency: no data file of it is copied
 * here, and `endings.dictionary.test.ts` keeps it out of the package.
 *
 * Entries alone would prove nothing, because «трамвая» and «героя» are inflected
 * forms: the dictionary holds them as an entry plus affix rules. The rules are
 * expanded here. This dictionary's affix file needs only the plain part of the
 * format (one-character flags, suffix rules, no chained suffixes and no
 * compounding), and an unknown directive throws, so a new version that needs more
 * fails loudly instead of checking less.
 */
import dictionary from "dictionary-uk";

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
export function visitUkrainianForms(visit: (form: string) => void): void {
  const affix = dictionary.aff.toString();
  const entries = dictionary.dic.toString();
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

/**
 * The words the classifier can read in a Ukrainian form, lowercased. It reads
 * runs of letters, so «казна-чия» is two words. An apostrophe splits a word too,
 * and people leave it out: «м'ясо» is read as «м» and «ясо», or typed «мясо».
 */
export function wordsOf(form: string): string[] {
  const lower = form.toLowerCase();
  const read = lower.match(/\p{L}+/gu) ?? [];
  return lower.includes("'") ? [...read, ...wordsOf(lower.replaceAll("'", ""))] : read;
}

/**
 * Words of the subtitle corpus that are not Ukrainian evidence although the
 * dictionary accepts them. Most are everyday Russian words that also spell a rare
 * Ukrainian form: «меня» is a form of «мень», a fish. The corpus has them from
 * Russian subtitle lines. «ім», «нб» and «пам» are fragments.
 */
export const NOT_UKRAINIAN_EVIDENCE: ReadonlySet<string> = new Set(
  (
    "да даже ей ему ее конечно меня мне надо ни но он потом потому сюда только " + "ім нб пам"
  ).split(" "),
);
