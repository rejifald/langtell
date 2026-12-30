---
"langtell": patch
---

Remove the Russian words from the Ukrainian frequent list. Its subtitle corpus carries Russian lines, so 105 of its 377 entries were Russian words («что», «как», «спасибо») or fragments. A word that both languages list counts for neither, so these silently cancelled the same words in the Russian list. «Спасибо, хорошо, сейчас приду» now reads `ru` at rung `2b` instead of `unknown`. The other 272 entries keep their order.
