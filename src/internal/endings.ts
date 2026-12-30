/**
 * The endings layer of rung 2c: word endings that Russian uses and Ukrainian
 * does not, hand-picked.
 *
 * An ending is admitted only through the dictionary gate
 * (`src/endings.dictionary.test.ts`): every word a full Ukrainian dictionary
 * forms with it must be on that ending's `exceptions`, and a word on the list is
 * never evidence, whichever roster is active. An ending Ukrainian forms words
 * with freely is not admitted at all, because its list could never be complete:
 * `-ого` alone collides with over 98,000 Ukrainian forms, `-ка` and `-ки` with
 * tens of thousands.
 *
 * Which OTHER languages use an ending is stated on their profiles, not here: an
 * ending shared by two candidates decides nothing between them.
 *
 * Behind `langtell/profiles`, like the word lists: the zero-dependency core
 * never imports it.
 */
import type { WordEnding } from "../types.js";

/** Space-separated so that a long list stays readable and diffs by line. */
const words = (list: string): readonly string[] => list.trim().split(/\s+/u);

/** Feminine adjectives («кожаная»). The exceptions are mostly genitives of nouns
 *  in -ай («трамвая», «Миколая»). */
export const AYA: WordEnding = {
  ending: "ая",
  exceptions: words(`
    абая автошахрая агесилая аглая алабая асагая атманая бабая баглая бажая бакая
    балабая балая барклая бахчисарая безкрая білая бокшая бородая бритая бугая бурлая
    бучая вагая валдая вахлая вересая вертухая волочая воропая гайдая галатасарая галая
    гбая герая глашатая глитая горая горностая грицая гулая ґерая даная дармограя дебая
    джедая джеремая джулая добродбая дубая електротрамвая єрмолая жалая жулая заграя
    замглая зантарая захожая зграя здоровая ісая калантая каракая карзая кацая
    кібершахрая клапая клая клочая коврая коллонтая колонтая конограя копая коровая
    кубая кугая кудлая кулая курая кустаная лабая лихолая лієпая лобая лутая луцая
    маклая малахая малая мамая масая махлая миколая миная минтая михая міколая міхая
    многая мордехая мототрамвая мужлая мумбая мурая навзікая нагая некулая неокрая
    нерушая нехая нечая николая ничая ніколая ногая носая одая папая паттая пацая підгая
    пітахая плая поліцая рапая ратая ротая ручая салабая самурая сапсая сипая скрипая
    скурвая солонтая сооронбая субудая сургая талалая тарадая таргітая травозная тракая
    трамвая тугая фіцая фрая хюндая цілокрая цхакая чапая ченная чернобая чорнобая чубая
    чугая чурая чухрая шабтая шаламая шалая шамрая шанхая шарая шарлая шахая шахрая
    шемая шенгелая ширококрая шугая юрая
  `),
};

/** Feminine soft adjectives («синяя»). */
export const YAYA: WordEnding = {
  ending: "яя",
  exceptions: words(`
    гультяя котяя митяя пильтяя скупердяя федяя шолудяя шяуляя
  `),
};

/** Neuter adjectives («моторное»). The exceptions are borrowed nouns. */
export const OE: WordEnding = {
  ending: "ое",
  exceptions: words(`
    алое апное гогенлое диспное каланхое каное олігопное
  `),
};

/** Plural adjectives and verbal nouns («мужские», «крепление»). Ukrainian has -ії
 *  and -ння, so no Ukrainian word collides. */
export const IE: WordEnding = {
  ending: "ие",
  exceptions: [],
};

/** Adjectives («городской», «кожаной»). The exceptions are nouns («герой»). */
export const OY: WordEnding = {
  ending: "ой",
  exceptions: words(`
    аналой антигерой археозой барабой бережной боровой бронєвой вигой відеогерой вікалой
    вкой впокой геморой герой гобой годой грейджой гумконвой дебой джанкой джой доозброй
    занепокой засвой заспокой ізгой інкалой кайнозой квазігерой кіногерой ковбой козодой
    конвой корчной крамськой криптозой левкой лжегерой маккой мезозой мелфой моллой
    мультгерой накой настрой негерой неозой непокой ністелрой ніцой обеззброй озброй
    освой отой палеозой палеопротерозой параной перенастрой переозброй перетой пермалой
    підстрой плейбой плой позатой покой поплой порногерой пригой присвой пристрой
    протерозой псевдогерой рахой роззброй розстрой рудой руцькой рябой савой секвой
    сисой ской спецконвой строй супергерой супермалой тамтой телегерой толстой
    трубецькой узброй укой упокой уренгой фанерозой ханой хвой яровой
  `),
};

/** Nouns («станция»). Ukrainian has -ція, so no Ukrainian word collides. */
export const TSIYA: WordEnding = {
  ending: "ция",
  exceptions: [],
};

/** Nouns («мощность»). Ukrainian has -ість; the exceptions are the few nouns that
 *  keep the о. */
export const OST: WordEnding = {
  ending: "ость",
  exceptions: words(`
    брость волость жимолость замость іскорость капость кость милость млость накапость
    обрость парость попость порость судость трость хльость
  `),
};
