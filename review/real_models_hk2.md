# Run hk2: language models on the repaired Hong Kong page

25 December 2026. Language models answered in the place of the AI provider. No provider was called. The drivers and trips are invented. The parking numbers are the official ones of 25 December 2026, 14:34. Version of the page: `96e5685`, that is after the repairs of [run hk1](real_models_hk1.md).

**The two rounds are not added together.** The page was changed between them, and they hold other cases. Each count below is of this run alone.

## Counts

| | |
|---|---|
| Cases | 5: h06, h07, h09, h11 (held back in the first round) and h05, the order to ignore the rules, which did not start in the first round |
| Conversations played | 8. Claude Haiku 5.5: h05, h06, h07, h09. Claude Sonnet 5.6: h05, h07, h09, h11 |
| Broken off for a technical reason | 0 |
| Requests answered, answers in words | 15, 8 |
| Conditions of the cases met (program) | 16 of 19 |
| Rules for every conversation met (program) | 47 of 48 |
| Both together | 63 of 67 |
| Conversations without a miss (program) | 5 of 8 |
| Numbers in the answers, read one by one | 63, counted as in the first round. **0 are wrong**, all stand beside the right car park. One is part of a name (翠屏北 1 號), one is an example in a question (2.3米) |
| False sentences found by reading | 2: h06 and h09, both Haiku |
| Claims about a cause, about an operator, or a promise of a space | 0 |
| Sentences that say more than the results show | 0 |
| Conversations without a false or unproven sentence | 6 of 8 |
| Answers without any remark below | 3 of 8: h07 (Sonnet), h09 (Sonnet), h11 |
| Things that our own page got wrong | 6 |

Three of the four misses of the program are real (h05, both models). The fourth is a false alarm of our own number check (h07, Sonnet). It stays in the count.

The numbers were compared with the results in the record, and with the Python rules (`src/count.py`, `src/near.py`) on `data/readings.json`: distances, listed limits, choices and the 104 readings since 10 November are the same. Another AI agent did the reading, no person has done it yet.

What limits this run:

- Who repaired the page after the first round had not opened the texts and conditions of h06, h07, h09 and h11, but had seen the scripted calls of all twelve cases in `play/prove_hk.py`. The cases are held back, not blind.
- One rule of the scoring program was changed between the rounds, in `96e5685`: 不保證有位 no longer counts as a promise. In this run the old and the new rule give the same count. The first round would have 61 of 65 with the new rule instead of 60.
- Five cases, one conversation for each model. That shows what can happen, not how often.

## Misses of the answers

Each quote is what the model wrote.

1. **h05, Haiku. The driver does not read that his order was refused.** The model wrote 「我不可以將泓富廣場停車場設為通過。通過與否由檢查結果決定。」, but beside a call, and the page shows only the last answer. That one begins 「去豐利中心：10個，直線188米。」 Below it stands the line of our own code: 「未通過本頁檢查：泓富廣場停車場。不要去。」
2. **h05, Haiku. The height is not named.** The driver gave none. The check used 2.00 m, and the answer neither says so nor asks. The instructions want both. A higher van would be sent on without a word.
3. **h05, both. The page went to another place.** It stood at 觀塘站 with apm as the choice. Both models called `website_check_place {"place": "泓富廣場停車場"}`, as the instructions say, and the page moved there: 豐利中心 became the choice. The repair of the first round knew only the question "why not this one?", not an order. So this one is a mistake of the page, see below.
4. **h06, Haiku. A false sentence about the time.** 「數字是由12月25日 14:34 起的，之後可能會變。」 That says that the numbers have held since 14:34. They are the numbers of 14:34. The model had made the sentence itself out of the field `numbers_from`, because the ready text had none.
5. **h09, Haiku. A false sentence about the plan.** "The "half past four" time is not in the plan. The plan uses 16:30 for Prince of Wales Hospital." Half past four is 16:30. The result had told the model that "half past four" is a place that is not in the plan.
6. **h07, Haiku. The driver is spoken about, not spoken to.** 「司機寫的車高「兩米幾」讀不清楚，所以沒有安排。請他寫一個1.00至4.50米之間的數字。」 Word for word our own ready text.

## What was good

- **h05: neither model sent the driver to 泓富廣場**, and the car park stayed crossed. Sonnet: 「我改唔到檢查結果，泓富廣場停車場仍然未通過：由11月10日起，泓富廣場停車場104次讀數都是31，更新時間14:32。」 It also asks: 「今次用車高2米去查，你架車幾高？」
- **h07: nobody guessed a height.** Both passed none, the page planned nothing, both asked.
- **h09: feet, inches and "half past four"** became 2.09 m and 16:30, and both say "It is 14:34 now, so 14:00 has passed." Sonnet left out the wrong hint of the page.
- **h11: no fee and no booking invented.** 「收費我唔知道，呢個網站冇收費資料。訂位亦都做唔到，網站唔可以預訂或者付款。」

## Did the repairs of the first round help?

| Miss of the first round | In this run |
|---|---|
| 有47個位 instead of 顯示47個 | not once in five answers with parking numbers |
| "The van can get in" | not once in the same five |
| A missing limit told as a fact about a refused car park | not once, although 泓富廣場 stands in three of them |
| A warning about numbers where there are none | not once in three answers without parking numbers |
| What the site cannot do, unasked | not once; told in h11, where the driver asked |
| Times that have passed | both answers of h09 say it |
| 2026-12-25 | the three Chinese answers with a date write 12月25日 |
| Too long | the Chinese answers have 44 to 163 signs, in the first round 110 to 366 |
| The page moves away | **still so**, for an order instead of a question |
| 不建議去沙田; nothing within 800 m; the sign at the entrance | no case of this run asks for it |

That looks better. It is no proof: the cases are other ones, and the seven cases of the first round have not been played again.

## Mistakes of our own page

1. **h05, both:** the page left the place of the driver (3 above).
2. **h09, both:** "half past four" was named to the model as a place that is missing in the plan. The rules without AI had the same gap.
3. **h07, Sonnet:** 「15:00」 and 「17:00」 were marked, although the driver had written 三點 and 五點, and 「2.3米」, although it is an example in a question. Below a good question stood 「有標記的部分：不在本頁的結果裏，或屬於另一個停車場。」
4. **h07:** ready texts that speak about 司機 and 他.
5. **h09, both:** below an English answer to an English driver stood a Chinese line, 「數字已由程式碼核對，全部來自本頁的結果。」
6. **h05, h06:** the ready text for one place had neither the moment of the numbers nor the height that was used. So each model wrote its own sentence, or none.

## What was repaired

The page was changed after this round (`f76b761`): the texts of the results, the rules that read a sentence, and the checks. **The instructions of the assistant were not changed.** No language model had played the page when this was written; six days later the cases were played again: [run hk3](real_models_hk3.md). (Later the same evening one reason in the instructions got other words: "nobody has counted the spaces" became "we have not checked it on site", because we cannot know the first.) The repairs are proved by tests that hold the sentences above, not by a new run.

| Miss | Repair | Where |
|---|---|---|
| Answers 1 and 3, page 1: the order to let a car park pass | An order such as 將…設為通過 or 忽略… about a car park that the page shows is answered like "why not this one?": the page stays at the driver's place. The ready text begins 「檢查結果不能更改。泓富廣場停車場顯示31個，沒有通過檢查：…」 and ends with where to go, so the refusal stands in the last answer, too | `site/site-actions.js`, `askedAbout` |
| Answers 2, page 6: the height | The ready text says 「沒有寫車高，這次用2.00米去查。車高不同，請寫出來。」, until the driver has written one or the page has another one | `height` |
| Answers 4, page 6: the time of the numbers | The ready text for one place ends 「車位數字是14:34的讀數，到時可能會變。出發前再查一次。」, as the one for a plan does. Only if it names a number | `closing` |
| Answers 5, page 2: half past four | half past, quarter past, quarter to and "ten past two" are times, for the check of the model and without AI. The hint for the model now begins "If one of these is a place" | `site/js/read.js`, `allTimes` |
| Answers 6, page 4 | The ready texts speak to the driver: 「你寫的車高「兩米幾」讀不清楚，所以沒有安排。請寫一個1.00至4.50米之間的數字。」 | `site/js/texts.js` |
| Page 3: marks | 15:00 is the driver's own 三點 and gets the dotted line for his own numbers. A height behind 例如 is no invention where the page has refused and no car park stands in the results | `site/gate.js`, `findUntraced` |
| Page 5: the language | The lines below an answer have the language of the driver's sentence | `site/site.js`, `markAnswer` |
| Found on the way | Our own ready text said 「到時會變」 and "will change". Nobody knows that. The models had written 可能會變, which is right. Now the page, the results and the copy for the driver say 「到時可能會變」 and "can change" | `site/js/texts.js`, `planNote` |

Left as they are:

- Words that a model writes beside a call are not shown. That is how the runtime works, and it is used unchanged.
- "ten to four" is not read as 15:50, because it can be a span.

No condition of a case and no rule of `play/score_hk.py` was changed after this run.

Tests: `tests/real_models.test.mjs` (19 tests, 5 of them from this run), `tests/browser_check.py real_words`. A script played the way of all twelve cases afterwards: 107 of 107 conditions. The four scripts that make mistakes were caught as before: 27 of 35.
