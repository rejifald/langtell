/** Rung 2c, the curated evidence: what is a piece, what argues against it, and
 *  where the rung sits. Off by default: `src/option-off.test.ts`. */
import { describe, expect, it } from "vitest";
import { be, bg, en, kk, ru, uk } from "../profiles.js";
import type { LanguageProfile } from "../types.js";
import {
  classifyBySnippet,
  type ClassifyOptions,
  type Rung3Resolver,
  type SnippetVerdict,
} from "./classify.js";

const ON: ClassifyOptions = { curatedEvidence: true, isolateScripts: true };
const DEFAULT_ROSTER = [uk, en, ru];

const read = (
  text: string,
  roster: readonly LanguageProfile[] = DEFAULT_ROSTER,
  rung3?: Rung3Resolver,
): SnippetVerdict => classifyBySnippet(text, roster, rung3, ON);

const says =
  (language: string): Rung3Resolver =>
  () => ({ language, margin: 0.3, rung: 3 });

/** What rung 2c counted for Russian, read through a backstop that answers `ru`. */
const russianPieces = (text: string, roster: readonly LanguageProfile[] = DEFAULT_ROSTER) =>
  read(text, roster, says("ru")).pieces;

describe("rung 2c — deciding", () => {
  it("reads two Russian endings as Russian, with the lead as the margin", () => {
    expect(read("Сумка женская кожаная")).toEqual({
      language: "ru",
      margin: 2,
      rung: "2c",
      discriminating: true,
      pieces: 2,
    });
  });

  it("reads a curated word and an ending as two", () => {
    expect(read("Набор для сумки")).toMatchObject({ language: "unknown" });
    expect(read("Набор для разборки мотоциклетной цепи")).toMatchObject({
      language: "ru",
      rung: "2c",
      pieces: 3,
    });
  });

  it("abstains on one, and the ladder goes on", () => {
    const text = "Крючок для мотоциклетной сумки";
    expect(read(text)).toMatchObject({ language: "unknown", rung: null });
    expect(read(text, DEFAULT_ROSTER, says("ru"))).toMatchObject({ rung: 3, pieces: 1 });
  });

  it("comes after rung 2a and before rung 2b", () => {
    expect(read("Сумка и кожаная женская")).toMatchObject({ language: "ru", rung: "2a" });
    // «хочешь» alone is a rung-2b word.
    expect(read("хочешь")).toMatchObject({ rung: "2b", pieces: 0 });
    expect(read("хочешь женская кожаная")).toMatchObject({ language: "ru", rung: "2c" });
  });

  it("leaves `pieces` out when an earlier rung decided, and on unknown", () => {
    expect(read("Шкіряна сумка")).not.toHaveProperty("pieces");
    expect(read("Кофе и чай")).not.toHaveProperty("pieces");
    expect(read("Кабель для телефона")).not.toHaveProperty("pieces");
  });
});

describe("rung 2c — what is a piece", () => {
  it("reads an ending only on words of four letters or more", () => {
    expect(russianPieces("Доставка злая городская")).toBe(2);
    expect(russianPieces("Доставка моя городская")).toBe(1);
    expect(russianPieces("Доставка ная городская")).toBe(1);
  });

  it("counts a repeated word once", () => {
    expect(russianPieces("Сумка кожаная, КОЖАНАЯ, кожаная")).toBe(1);
  });

  it("counts a word once when its ending matches too", () => {
    const both: LanguageProfile = {
      ...ru,
      words: { function: [], frequent: [], curated: ["кожаная"] },
    };
    expect(russianPieces("Сумка кожаная", [uk, both])).toBe(1);
  });

  it("reads a curated word of any length", () => {
    expect(russianPieces("Сумка из бисера")).toBe(1);
  });

  it("does not read a curated word inside a longer one", () => {
    expect(russianPieces("Стол")).toBe(1);
    expect(russianPieces("Столик")).toBe(0);
  });

  it("gives nothing for an exception", () => {
    expect(russianPieces("Герой трамвая")).toBe(0);
  });

  it.each([
    ["ая", "кожаная"],
    ["яя", "зимняя"],
    ["ое", "моторное"],
    ["ие", "мужские"],
    ["ой", "городской"],
    ["ция", "станция"],
    ["ость", "мощность"],
  ])("reads -%s", (_ending, word) => {
    expect(russianPieces(`Лампа ${word}`)).toBe(1);
  });

  it("does not read the endings Ukrainian shares", () => {
    expect(russianPieces("Нового ланцюга для сумки")).toBe(0);
  });
});

describe("rung 2c — candidate-relative", () => {
  it("drops a curated word another candidate has", () => {
    // Bulgarian has «набор» and not «кошелек».
    expect(russianPieces("Набор кошелек", [uk, ru])).toBe(2);
    expect(russianPieces("Набор кошелек", [uk, ru, bg])).toBe(1);
  });

  it("drops an ending another candidate uses", () => {
    expect(russianPieces("Сумка женская кожаная", [uk, ru, be])).toBe(0);
    expect(russianPieces("Куртки мужские зимние", [uk, ru, bg])).toBe(0);
    expect(russianPieces("Куртки мужские зимние", [uk, ru, be])).toBe(2);
    expect(russianPieces("Станция", [ru, kk])).toBe(0);
  });

  describe("against the words of another candidate's lists", () => {
    const ukWith = (...frequent: string[]): LanguageProfile => ({
      ...uk,
      words: { function: [], frequent },
    });
    const text = "Сумка женская кожаная зимняя";

    it("takes them off the lead", () => {
      expect(read(text, [ukWith(), ru])).toMatchObject({ rung: "2c", margin: 3 });
      expect(read(text, [ukWith("сумка"), ru])).toMatchObject({ rung: "2c", margin: 2 });
    });

    it("counts a word that is evidence for both candidates for neither", () => {
      expect(read(text, [ukWith("кожаная"), ru])).toMatchObject({ rung: "2c", margin: 2 });
    });

    it("is negative for a winner the pieces argue against", () => {
      const verdict = read("Сумка женская кожаная", [ukWith("сумка"), ru]);
      expect(verdict).toMatchObject({ language: "uk", rung: "2b", pieces: -2 });
    });
  });
});

describe("rung 2c — quotations and scripts", () => {
  it("does not read a quoted brand, however much of the text it is", () => {
    expect(russianPieces('Крем "Чистая вечерняя линия"')).toBe(0);
    expect(russianPieces("Крем «Чистая вечерняя линия»")).toBe(0);
    expect(russianPieces("«Большая городская распродажа»")).toBe(0);
  });

  it("reads an unquoted brand like any other Russian words", () => {
    // The accepted cost of listing «линия», a word that is Russian only.
    expect(russianPieces("Крем Чистая линия")).toBe(2);
    expect(russianPieces("Крем «Чистая линия»")).toBe(0);
  });

  it("still reads the words outside the quotation", () => {
    expect(read('Сумка женская кожаная "Лампа"')).toMatchObject({ language: "ru", rung: "2c" });
  });

  it("runs on a minority-script span, without its quotations", () => {
    const latin = "| Leather Crossbody Bag Large Size 2026 Collection";
    expect(read(`Кожаная женская сумка ${latin}`)).toMatchObject({
      language: "ru",
      rung: "2c",
      pieces: 2,
    });
    expect(read(`Сумка "Кожаная женская" ${latin}`)).toMatchObject({ language: "en" });
  });

  it("is withdrawn when the text contradicts the winner", () => {
    // Two Russian endings beside a letter Russian does not have.
    const noI: LanguageProfile = { ...uk, alphabet: uk.alphabet.replace("і", "") };
    expect(read("Сумка женская кожаная ціна", [noI, ru])).toMatchObject({ language: "unknown" });
  });
});
