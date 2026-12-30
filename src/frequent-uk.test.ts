/** The Ukrainian frequent list holds Ukrainian words only. Its corpus carries
 *  Russian subtitle lines, and a Russian word in this list cancels the same word
 *  in Russian's: see `scripts/generate-uk-frequent.mjs`. */
import { beforeAll, describe, expect, it } from "vitest";
import { NOT_UKRAINIAN_EVIDENCE, visitUkrainianForms, wordsOf } from "./fixtures/ukrainian.js";
import { classifyBySnippet } from "./internal/classify.js";
import { ru, uk } from "./profiles.js";

const frequent = uk.words?.frequent ?? [];

describe("the Ukrainian frequent list", () => {
  const inDictionary = new Set<string>();

  beforeAll(() => {
    const listed = new Set([...frequent, "что"]);
    visitUkrainianForms((form) => {
      for (const word of wordsOf(form)) if (listed.has(word)) inDictionary.add(word);
    });
  }, 60_000);

  it("holds only words the Ukrainian dictionary has", () => {
    expect(frequent.filter((word) => !inDictionary.has(word))).toEqual([]);
    expect(inDictionary.has("что")).toBe(false);
  });

  it("holds no Russian word that only spells a rare Ukrainian form", () => {
    expect(frequent.filter((word) => NOT_UKRAINIAN_EVIDENCE.has(word))).toEqual([]);
  });

  it("holds none of the everyday Russian words it arrived with", () => {
    const russian =
      "что как нет если есть здесь когда только хорошо спасибо сейчас сегодня почему меня";
    expect(russian.split(" ").filter((word) => frequent.includes(word))).toEqual([]);
  });

  it.each([
    "Спасибо, хорошо, сейчас приду",
    "Привет! Спасибо, сегодня никогда",
    "Здесь всегда хорошо",
  ])("lets rung 2b read «%s» as Russian", (text) => {
    expect(classifyBySnippet(text, [uk, ru])).toMatchObject({ language: "ru", rung: "2b" });
  });
});
