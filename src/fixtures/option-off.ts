/**
 * What `langtell@0.7.0` is asked, and how, to prove that a new option changes
 * nothing while it is off. `option-off-0.7.0.json` holds that release's answers;
 * `src/option-off.test.ts` compares them with this code's.
 *
 * The answers depend on the word lists too. When a later change edits a list on
 * purpose, record them again with the code of the last release before the option
 * in question and the lists of today: run {@link answers} with that release's own
 * `classifyBySnippet` and `compile` from npm, and this repo's `getProfiles`. Then
 * the comparison still shows what the code changed, and nothing else.
 */
import type { compile } from "../compile.js";
import type { ClassifyOptions, classifyBySnippet, Rung3Resolver } from "../internal/classify.js";
import type { getProfiles } from "../profiles.js";

interface Release {
  classifyBySnippet: typeof classifyBySnippet;
  compile: typeof compile;
  getProfiles: typeof getProfiles;
}

const ROSTERS: readonly (readonly string[])[] = [
  ["uk", "ru"],
  ["uk", "en", "ru"],
  ["uk", "en", "ru", "be"],
  ["en", "ru"],
  ["kk", "ru", "uk"],
];

/** Texts that reach every rung and every branch around it: marker letters, none,
 *  each admitted ending and its exceptions, quotations, mixed scripts, vetoes. */
const TEXTS: readonly string[] = [
  "Сумка женская кожаная",
  "Сумка жіноча шкіряна",
  "Набор для разборки мотоциклетной цепи",
  "Набір для розбирання мотоциклетного ланцюга",
  "Палатка туристическая трехместная",
  "Намет туристичний тримісний",
  "Лампа настольная светодиодная",
  "Лампа настольна для школяра",
  "Масло моторное синтетическое",
  "Перчатки мужские зимние утепленные",
  "Зарядная станция большой мощности",
  "Зарядна станція великої потужності",
  "Синяя осенняя куртка",
  "Герой трамвая",
  "Зграя голубов",
  "Милость и кость",
  'Крем "Чистая линия"',
  'Крем для рук "Мягкая ночная забота" 75 мл',
  "«Большая городская распродажа»",
  "Новая кожаная сумка | Leather Crossbody Bag Large 2026",
  "Кожаная женская сумка | Leather Crossbody Bag Large Size 2026 Collection",
  "Шкіряна жіноча сумка | Leather Crossbody Bag Large Size 2026 Collection",
  "Кабель для зарядки телефона",
  "Обогреватель для дома",
  "Кофе и чай",
  "работа",
  "робота",
  "Это объявление",
  "Щось нове",
  "Мова і культура Беларусі маюць багатую гісторыю",
  "Новая зимовая куртка для дзяцей",
  "Маладая мова",
  "Ново решение за вашето здание",
  "Това е ново",
  "Влияние и значение",
  "Нова книга за деца",
  "Ова е добро",
  "Ово је добро",
  "Полиция және қауіпсіздік",
  "Жаңа дүние",
  "Interview with Володимир Зеленський on CNN",
  "Leather bag",
  "https://example.com/novaya-sumka",
  "@shop #скидка",
  "12345",
  "",
];

/** Shows exactly what the classifier hands its backstop, and always answers. */
const backstop: Rung3Resolver = (text, scoped) => {
  const winner = scoped[text.length % scoped.length];
  return winner ? { language: winner.code, margin: text.length / 1000, rung: 3 } : null;
};

/** A result as text, every field of it, so a field that should not be there shows. */
const show = (result: object): string =>
  Object.entries(result)
    .map(([key, value]) => `${key}=${value}`)
    .join(" ");

/** Every text through every roster, with and without `isolateScripts` and a
 *  backstop, one line each. */
export function answers(release: Release): string[] {
  const lines: string[] = [];
  for (const codes of ROSTERS) {
    const roster = release.getProfiles(codes);
    // Beside the written texts, runs of each language's own common words.
    const runs = roster.flatMap(({ words }) =>
      [0, 5, 40, 90].map((from) => (words?.frequent ?? []).slice(from, from + 5).join(" ")),
    );
    for (const isolateScripts of [false, true]) {
      const options: ClassifyOptions = { isolateScripts };
      const detect = release.compile({ candidates: roster, isolateScripts });
      for (const text of [...TEXTS, ...runs]) {
        const { language, confidence } = detect({ text });
        lines.push(
          [
            codes.join("+") + (isolateScripts ? " isolated" : ""),
            text,
            show(release.classifyBySnippet(text, roster, undefined, options)),
            show(release.classifyBySnippet(text, roster, backstop, options)),
            show({ language, confidence: confidence.toFixed(6) }),
          ].join(" | "),
        );
      }
    }
  }
  return lines;
}
