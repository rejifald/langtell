/**
 * Rebuild `FREQUENT_GENERATED.uk` in `src/internal/frequent.ts` from its corpus.
 *
 *   pnpm run generate:uk-frequent
 *
 * The corpus is OpenSubtitles, and part of its "Ukrainian" text is Russian
 * subtitle lines, so its top words include «что», «как» and «нет». The first 400
 * words of two letters or more are taken, and a word stays only if Ukrainian can
 * spell it, the Ukrainian dictionary has it, and it is not named in
 * `NOT_UKRAINIAN_EVIDENCE`. Corpus order is kept. `src/frequent-uk.test.ts` holds
 * the committed list to the same rule.
 *
 * Words with є or ї never pass the first pattern. That is how the list was first
 * made, and it costs nothing: such a letter decides at rung 1.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { NOT_UKRAINIAN_EVIDENCE, visitUkrainianForms, wordsOf } from "../src/fixtures/ukrainian.ts";

const CORPUS =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/f8a65e6ddc17e0baa2e366a909986798d8dbe55b/content/2018/uk/uk_50k.txt";
const CORPUS_SHA256 = "881686fe66a168b79f6a9ee2f6cbbf944cfb12bfb7040913ef535cb29bd86ec9";
const TARGET = new URL("../src/internal/frequent.ts", import.meta.url);

const response = await fetch(CORPUS);
if (!response.ok) throw new Error(`${response.status} for ${CORPUS}`);
const corpus = await response.text();
const digest = createHash("sha256").update(corpus).digest("hex");
if (digest !== CORPUS_SHA256) throw new Error(`The corpus changed: ${digest}`);

const top = corpus
  .split("\n")
  .map((line) => line.split(" ")[0] ?? "")
  .filter((word) => /^[а-яёіґ']{2,}$/u.test(word))
  .slice(0, 400);

const wanted = new Set(top);
const ukrainian = new Set();
visitUkrainianForms((form) => {
  for (const word of wordsOf(form)) if (wanted.has(word)) ukrainian.add(word);
});

const kept = top.filter(
  (word) => !/[ыэёъ]/u.test(word) && ukrainian.has(word) && !NOT_UKRAINIAN_EVIDENCE.has(word),
);

const source = readFileSync(TARGET, "utf8");
const block = /^ {2}uk: \[\n[^\]]*\],$/mu;
if (!block.test(source)) throw new Error("No `uk` list in src/internal/frequent.ts");
const list = kept.map((word) => `    "${word}",\n`).join("");
writeFileSync(TARGET, source.replace(block, `  uk: [\n${list}  ],`));
console.log(`${kept.length} of ${top.length} words kept`);
