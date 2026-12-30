---
"langtell": minor
---

`curatedEvidence` now reads Russian words as well as word endings, so more short Russian titles without a distinctive letter are recognised.

- Profiles have an optional `words.curated` list, read by rung `"2c"` only. `ru` ships 1,099 words of product and video titles («набор», «чехол», «обзор»), and none of them is a form in a full Ukrainian dictionary. The other Cyrillic profiles state which of those words they share.
- A word is one piece even when its ending counts too, and rung `"2c"` still needs a lead of two. «Набор для разборки мотоциклетной цепи» now reads `ru` instead of `unknown`.

Behaviour without the option is unchanged. The `langtell/profiles` data grows from about 6.5 kB to 13 kB compressed.
