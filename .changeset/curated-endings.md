---
"langtell": minor
---

Add an opt-in `curatedEvidence` option that recognises short Russian titles without a distinctive letter by their word endings.

- `classifyBySnippet(text, candidates, rung3, { curatedEvidence: true })` reads a new rung, `"2c"`, between `"2a"` and `"2b"`. It counts words of four letters or more whose ending only one candidate uses, and answers with a lead of two or more (`CURATED_MIN_LEAD`). «Сумка женская кожаная» now reads `ru` instead of `unknown`. Quoted words are not read.
- The verdict carries `pieces` when rung 2c was read: the net lead it counted for the winning language, also when a later rung decided.
- `compile({ curatedEvidence })` forwards the option to the built-in text producer.
- Profiles have an optional `endings` field, and every Cyrillic profile states its own. The seven endings are `-ая`, `-яя`, `-ое`, `-ие`, `-ой`, `-ция` and `-ость`, each with the Ukrainian words that carry it as exceptions.

Off by default. Behaviour without the option is unchanged. `Rung` gains the member `"2c"`, so an exhaustive `switch` over it needs one more case.
