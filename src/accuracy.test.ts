import { describe, expect, it } from "vitest";
import { classifyBySnippet } from "./classify.js";
import { compile } from "./compile.js";
import { PROFILED_CODES, PROFILES, bg, getProfiles, sr } from "./profiles.js";

/**
 * A labelled sample of short Bulgarian and Serbian strings, and the accuracy of
 * the word rungs on it against the whole shipped roster.
 *
 * Written by hand for this test (headline- and title-shaped), and by the same
 * author as the word lists, so it is a regression guard and NOT an independent
 * measurement. No string is taken from a benchmark corpus.
 *
 * Baseline, measured at a9c4f44 before the lists were extended:
 *   bg (Cyrillic) 2/30 correct, 3 wrong · sr (Cyrillic) 9/30 correct, 6 wrong
 */
const BG = [
  "Какво ще бъде времето утре",
  "Искам да отида на море",
  "Къде можем да хапнем тук",
  "Нищо не разбирам от футбол",
  "Всичко за новия телефон",
  "Защо колата не пали сутрин",
  "Как се прави домашен хляб",
  "Най-добрите места за почивка",
  "Трябва ли да платя такса",
  "Цени на имотите в София",
  "Момче намери портфейл с пари",
  "Хубаво време през уикенда",
  "Още един ден без ток",
  "Кой спечели мача снощи",
  "Той не беше вкъщи вчера",
  "Обичам те повече от всичко",
  "Безплатно паркиране в центъра",
  "Как да отслабнем бързо и лесно",
  "Жена роди дете в такси",
  "Голям пожар край Пловдив",
  "Мъж спаси куче от реката",
  "Преди да купиш кола",
  "Нещата, които не знаеш за котките",
  "Ето какво каза министърът",
  "Здравей, как си днес",
  "Учениците се връщат в клас",
  "Нова болница отваря врати",
  "Само за един час",
  "Аз съм от малък град",
  "Колко струва билетът до Варна",
];

const SR = [
  "Шта ћемо данас кувати",
  "Нисам знао да је тако касно",
  "Како направити домаћи хлеб",
  "Зашто аутомобил неће да упали",
  "Где се налази најближа апотека",
  "Ово је најбољи филм године",
  "Све што треба да знате о порезу",
  "Јуче смо били на реци",
  "Цене станова у Београду",
  "Нико није очекивао такав резултат",
  "Још једна победа за репрезентацију",
  "Лепо време овог викенда",
  "Желим да научим да свирам",
  "Они су отворили нову болницу",
  "Колико кошта карта до Ниша",
  "Дечак пронашао новчаник са новцем",
  "Како брзо смршати без дијете",
  "Пре него што купите аутомобил",
  "Ништа нам није рекао",
  "Сутра почиње школска година",
  "Добар дан, како сте",
  "Хвала вам на помоћи",
  "Он ради у великој фирми",
  "Жена родила бебу у таксију",
  "Велики пожар код Новог Сада",
  "Мој брат живи у Немачкој",
  "Само за један сат",
  "Када стиже пролеће",
  "Ко је победио синоћ",
  "Волим те више од свега",
];

/** Latin-script Serbian with its own letters (č ć đ š ž). */
const SR_LATN_DIACRITICS = [
  "Šta ćemo danas kuvati",
  "Zašto automobil neće da upali",
  "Gde se nalazi najbliža apoteka",
  "Još jedna pobeda za reprezentaciju",
  "Cene stanova rastu već mesecima",
];

/** Latin-script Serbian that happens to use only a–z. */
const SR_LATN_PLAIN = ["Danas je lep dan", "Ovo je moj brat", "Hvala na pomoci"];

const roster = getProfiles(PROFILED_CODES);

function score(samples: readonly string[], expected: string) {
  const verdicts = samples.map((text) => classifyBySnippet(text, roster).language);
  return {
    n: samples.length,
    correct: verdicts.filter((v) => v === expected).length,
    wrong: verdicts.filter((v) => v !== expected && v !== "unknown").length,
  };
}

describe("labelled bg/sr sample", () => {
  it("reports accuracy per language", () => {
    expect({ bg: score(BG, "bg"), sr: score(SR, "sr") }).toMatchInlineSnapshot(`
      {
        "bg": {
          "correct": 21,
          "n": 30,
          "wrong": 3,
        },
        "sr": {
          "correct": 16,
          "n": 30,
          "wrong": 7,
        },
      }
    `);
  });
});

describe("Latin-script Serbian is unsupported", () => {
  it("is unknown when it uses a letter English does not have", () => {
    for (const text of SR_LATN_DIACRITICS) {
      expect(classifyBySnippet(text, roster).language, text).toBe("unknown");
    }
  });

  it("is flagged non-discriminating, and unknown under the strict mode, when plain a-z", () => {
    const strict = compile({ candidates: roster, nonDiscriminatingScript: "unknown" });
    for (const text of SR_LATN_PLAIN) {
      expect(classifyBySnippet(text, roster), text).toMatchObject({
        language: "en",
        discriminating: false,
      });
      expect(strict({ text }).language, text).toBe("unknown");
    }
  });
});

describe("bg/sr word lists are owned by one language", () => {
  // Set-difference credits a word to whoever alone lists it, so a word another
  // language also uses must be listed by both. `онда` (kk "there"), `ко` (ru
  // "to"), `можемо` (uk) and `кажи` (mk) are left out of sr for that reason.
  // Exceptions: `са` (bg and sr both list it), `ще` (uk lists it too) and the
  // older bg entries `ние`/`вие`, which the mk frequent list also carries.
  const deliberatelyShared = new Set(["са", "ще", "ние", "вие"]);

  it.each([bg, sr])("$code function words appear in no other profile", (profile) => {
    const elsewhere = new Set(
      Object.values(PROFILES)
        .filter((p) => p.code !== profile.code)
        .flatMap((p) => [...(p.words?.function ?? []), ...(p.words?.frequent ?? [])]),
    );
    const collisions = (profile.words?.function ?? []).filter(
      (word) => elsewhere.has(word) && !deliberatelyShared.has(word),
    );
    expect(collisions).toEqual([]);
  });
});
