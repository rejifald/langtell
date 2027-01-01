# bench — langtell detection benchmark

Measures langtell against an independent corpus, and reports **which token
caused each error** so a score turns into a diff against `src/profiles.ts`.

```sh
pnpm bench          # scores every engine over the frozen corpus
pnpm bench:report   # diagnostic: confusion, deciding tokens, calibration
pnpm bench:fetch    # MANUAL — re-downloads and re-freezes the corpus
```

## Corpus source and licence

The sentences in `corpus/tatoeba.jsonl` come from
[Tatoeba](https://tatoeba.org), written and translated by its contributors, and
are taken from the
[per-language sentence exports](https://tatoeba.org/en/downloads), which are
released under
[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). They keep that
licence: the MIT licence of this repository does not cover them.

Each row's `id` is `tatoeba:<iso639-3>:<n>`, and
`https://tatoeba.org/sentences/show/<n>` shows the sentence and its author.
Changes from the source: a deterministic sample of each export, with rows
containing URLs, mostly non-letters or fewer than 8 or more than 400 letters
left out, one row kept per identical text, and surrounding whitespace trimmed.
`corpus/manifest.json` records the URL, export date and sha256 of each source
file.

## Why it is built this way

**The corpus is frozen and committed; scoring never touches the network.** A
benchmark that fetches its samples at run time publishes numbers nobody can
reproduce. `pnpm bench:fetch` is a deliberate developer-machine step: it re-samples, rewrites
`corpus/tatoeba.jsonl` and `corpus/manifest.json`, and the resulting pull request
shows the corpus diff and the score diff together.

**Sampling is deterministic.** Seeded per language (`mulberry32`, seed derived
from the ISO 639-3 code), bucket-stratified across length, deduplicated by exact
text. Nothing calls `Math.random`.

**Three tracks, never one number.** They ask different questions, and a blend
would let a good result on one hide a bad result on another:

| Track                          | Question                                  | Correct answer |
| ------------------------------ | ----------------------------------------- | -------------- |
| **A** in-roster discrimination | the answer _is_ one of the eight — which? | the true label |
| **B** out-of-roster rejection  | the answer is none of the eight           | `unknown`      |
| **C** pairwise confusability   | two-language roster, head to head         | the true label |

Track B is stratified by how many candidates survive langtell's dominant-script
filter, because the three cases have different difficulty and different fixes:

- `none` — no candidate shares the script. Rejection is free; this is the control.
- `lone` — one candidate in that script; it wins by elimination, flagged
  `discriminating: false`.
- `contested` — two or more; langtell believes it discriminated, so a wrong answer
  here carries no warning at all.

**Abstaining is scored as its own outcome**, not folded into accuracy. For
langtell's consumers `unknown` means "take no action", which is safe, while a
confident wrong answer is what causes harm. One accuracy figure prices them
identically and hides the tradeoff being tuned.

**franc is scored on the same corpus** with the same roster (`only:` the roster's
ISO 639-3 codes). A single engine's accuracy is uninterpretable alone — you
cannot separate "langtell is weak here" from "this slice is hard" without a
reference point.

## What this corpus does NOT measure

Stated plainly so no one reads the headline number as broader than it is.

- **Only the text signal.** The corpus is bare sentences, so `evidenceFromHtml`,
  `evidenceFromHeaders`, `evidenceFromNodeLang` and the fuser's
  context-vs-script guard contribute nothing. langtell's pitch is explicitly that
  it fuses page and transport metadata; none of that is exercised here.
- **Tatoeba is user-contributed.** A small fraction of rows are mislabeled, and
  that noise is inside the error budget. Read failures before believing them.
- **No topic-confound stratum.** A corpus where language and subject matter point
  at different countries is what exposes a detector that conditions on meaning
  rather than form. Tatoeba has no such stratum. Relevant to any future engine
  that is not purely formal.
- **`long` is thin.** Tatoeba favours short sentences — which is the regime
  langtell targets, but it means the paragraph bucket is the weakest-supported.

FLORES-200 would address the last three (parallel across 200 languages, so the
out-of-roster set comes free and topic is held constant). It is gated on
HuggingFace: accept the terms once at
<https://huggingface.co/datasets/openlanguagedata/flores_plus>, then export
`HF_TOKEN` before running `pnpm bench:fetch`. Not wired up yet.

## Layout

```
bench/
  corpus/
    tatoeba.jsonl   — the frozen slice (committed)
    manifest.json   — per-language provenance: URL, export date, sha256, row counts
  src/
    roster.ts       — the 8 profiled languages + the out-of-roster set, with the
                      stratum each entry exists to populate
    tatoeba.ts      — source: download, filter, deterministic stratified sample
    fetch.ts        — manual CLI: writes the frozen slice + manifest
    engines.ts      — the detectors under test + alien-letter ratio
    score.ts        — tracks A/B/C, three-way outcomes
    mine.ts         — set-difference attribution: which token decided what
    run.ts          — scoring CLI
    report.ts       — diagnostic CLI
```
