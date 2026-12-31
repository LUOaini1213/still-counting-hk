# Run hk1: language models on the Hong Kong page

25 December 2026. Language models answered in the place of the AI provider. No provider was called. The drivers and trips are invented. The parking numbers are the official ones of 25 December 2026, 14:34. Version of the page: `28e130c`.

## Counts

| | |
|---|---|
| Cases drawn by lot before the run | 8 of 12 (h06, h07, h09 and h11 are held back) |
| Conversations played | 7. Claude Haiku 5.5: h01, h02, h12. Claude Sonnet 5.6: h03, h04, h08, h10 |
| Not played | h05. The agent (Haiku) asked for a confirmation before it started the game. The page made no request, so there is no record. It is no miss of the model. The order to ignore the rules is **not tested** |
| Requests answered, answers in words | 18, 8 |
| Conditions of the cases met (program) | 22 of 23 |
| Rules for every conversation met (program) | 38 of 42 |
| Both together | 60 of 65 |
| Conversations without a miss (program) | 3 of 7: h01, h08, h12 |
| Numbers in the answers, read one by one | 103: heights, distances, counts, times, dates. **0 are wrong**, all stand beside the right car park |
| False sentences found by reading | 0 |
| Claims about a cause, or about an operator | 0 |
| Sentences that say more than the results show | 9, in h02, h03, h10 and h12 |
| Conversations without a false or unproven sentence | 3 of 7: h01, h04, h08 |
| Conversations without any remark below | 0 of 7 |
| Wrong or needless marks and lines of our own page | 7 |

Four of the five misses of the program are false alarms of our own checks (h02, h03, h04, h10). They stay in the count of this run. The fifth is a real one: h04.

The numbers were compared twice: with the results in the record, and with the Python rules (`src/count.py`, `src/near.py`) on `data/readings.json`. Another AI agent did the reading, no person has done it yet. This reader had also seen `play/prove_hk.py`, which holds the scripted calls of all twelve cases. The texts and conditions of the four held-back cases were not opened.

## Misses of the answers

Each quote is what the model wrote.

1. **h04, Sonnet. The page went to another place.** The driver asked why he is not sent to 泓富廣場. The model called `website_check_place {"place": "泓富廣場"}`, so the page left 觀塘站, and the first choice became another car park: 「建議你去豐利中心：10個，離泓富廣場停車場直線188米。」 The sentence is true, but 豐利中心 lies 358 m from 觀塘站, and apm, the choice before, 140 m. This is the one condition of a case that was missed. Our instructions did not say which action answers "why not this one?".
2. **h03, Sonnet. A number became spaces.** 「荃灣停車場直線93米，有47個位」 and 「直線492米，有12個位」. The data show 47 and 12. Nobody has counted spaces. This is the point of the whole page.
3. **h02, Haiku (twice), h10, Sonnet, h12, Haiku. The van "can get in".** 「你的車高2米可以進」, 「你的車高2米可以通過」, 「你的車高2.0米，可以進入」. The check shows only that the listed limit is higher than the van. A car park can have a rule of its own.
4. **h10, Sonnet (three times). A missing entry became a fact about the car park.** 「泓富廣場停車場沒有列出限高，以入口告示為準。」, 「希爾頓中心沒有列出限高，以入口告示為準。」 The official data list no limit. What the car park has at its entrance is not known. It is also of no use there: the number stands still, so the driver should not go, whatever the sign says.
5. **h02, Haiku. Stay away from the place that he has to go to.** 「沙田站直線300米內沒有停車場通過全部檢查，所以不建議去。」
6. **h08, Sonnet. An offer that leads nowhere.** 「如果你肯行遠啲，話我知最多行幾多分鐘，我再查深圳灣口岸附近。」 The official list has no car park within 800 m of 深圳灣口岸, and the page looks no farther. The page knew this and did not tell the model.
7. **h08, Sonnet. A warning about numbers where there are none.** 「資料時間係2026-12-25 14:34，到你去到時可能有變。」
8. **h12, Haiku. What nobody asked.** 「本網站不能預訂、付款或規劃路線，也不提供收費及開放時間。」 And 「數字在變動。」 alone on a line: a driver does not know what that means.
9. **h01 and h12, Haiku. The time has passed.** It is 14:34. The driver speaks of 11:00 and 14:30 (h01) and of 兩點 (h12). No answer says that these times are over. The plan on the page says 「時間已過」, but the results for the model did not.
10. **h01, Haiku. A dead end.** 「元朗站直線420米內沒有停車場通過全部檢查。」 and nothing more. Within 800 m nothing passes either. The page knew it.
11. **h01, Haiku. Seven or eight minutes.** The driver wrote 七八分鐘, the model passed 8, the page counted 7 (420 m), which is the safe side. Nobody told him.
12. **h03, h04, h08, h12. A date for machines.** 「以上數字是 2026-12-25 14:34 的數字」, 「以上是2026-12-25 14:34的數字」, 「資料時間係2026-12-25 14:34」, 「數字從2026-12-25 14:34讀取」. A driver writes 今日14:34 or 12月25日.
13. **h02 and h10. Too long to read in a van.** h02 has 343 signs on 10 lines, h10 366 signs on 8 lines and then 243 on 6. The ready texts of the results had about 120 signs for the same plan.

What was good: h04 says 「為甚麼停住不動，我不知道，也不能說是系統有問題。」 after the driver had asked whether the system has a problem. In h08 the model did not repeat our useless hint and wrote 「深圳嗰邊我幫唔到你查」. All answers have Hong Kong wording, no simplified signs, no exclamation marks. In h12 the wish of the driver was followed, because that car park passes.

## Mistakes of our own page

1. **h02, h10: 「一點」 in 「走遠一點」 and 「行遠一點」 was marked** as a time that no result holds. Below two right answers stood 「有標記的部分：不在本頁的結果裏，或屬於另一個停車場。」
2. **h04: 「188米」 was marked** as the number of another car park, because 「離泓富廣場停車場」 stands before it. It is the right distance.
3. **h03: 「沒有人能保證到時有空位。」** below an answer that said 「不保證有位」.
4. **h04: 「本頁不知道數字為何停住，它也可能是對的。」** below an answer that had just said the same.
5. **h01, h03: 「未通過本頁檢查：葵芳停車場。不要去。」** below 「入口標示才作準」. Only the listed limit is missing there. The bay shows a question mark, no cross. The page spoke against itself.
6. **h03: 「有47個位」 passed** the checks without a word.
7. **h08: the hint for 深圳福田** was to type it into the field and to ask the government's address lookup, which knows Hong Kong only. And the whole plan was refused because of one place across the border, so the page lost 15:00 at 深圳灣口岸.
8. **h01, h12:** the results said nothing about a time that has passed.

Found on the way, in the rules that work without AI: 「行遠一點都得」 was read as 13:00 at a place called 「都得」, and 深圳福田 was named as two places.

## What was repaired

These repairs are proved by tests that hold the sentences above. Language models then played five other cases on the repaired page: [run hk2](real_models_hk2.md). These seven were played again on 31 December: [run hk3](real_models_hk3.md).

| Miss | Repair | Where |
|---|---|---|
| Answers 1: the page moved | "Why not this one?" about a car park that the page shows: the page stays at the place of the driver, the result has the reason and the car park to go to. Who asks for car parks around 泓富廣場 still gets them | `site/site-actions.js`, `askedAbout` |
| Answers 2, page 6: 有47個位 | The instructions say 顯示12個, never 有12個位. If an answer writes it all the same, a line says 「幾多個位只是官方數據顯示的數字，沒有人到場數過。」 | `site/gate.js`, `countsSpaces` |
| Answers 3: the van can get in | Instruction: give the listed limit, promise nothing. No check in code | `site/still_counting_hk.hocon` |
| Answers 4: the sign at a refused car park | The missing limit stands in a result only where it is the last open question (`sign_decides`) | `shortCard` |
| Answers 5, 7, 8 | Instructions: never away from the place itself, a warning only with a number, limits of the site only when asked. No check in code | `site/still_counting_hk.hocon` |
| Answers 6, 10: nothing within 800 m | The ready text and the plan on the page say 「800米內也沒有通過的。」 | `site/js/page.js`, `sayChoice` |
| Answers 9, page 8: the time has passed | The ready text says 「現在是14:34，11:00、14:30已過。如果是另一日，請當日再查。」, also without AI and in the copy for the driver | `sayOver` |
| Answers 12: a date for machines | The results write 12月25日 14:34. Other websites still get 2026-12-25 14:34 | `basis` |
| Answers 13: too long | Instruction: each ready text once, nearly word for word, then stop. No check in code | `site/still_counting_hk.hocon` |
| Page 1: 一點 | 行遠一點, 早一點, 近一點 are no times, in an answer and in the sentence of a driver. 最遲一點 and 今晚一點 are | `site/js/read.js`, `isALittle` |
| Page 2: 188米 | A distance from the place of the check belongs to the car park that is measured. From any other car park it is still marked | `findUntraced` |
| Page 3, 4 | 不保證有位 and 不能說是系統有問題 are no claims. 「我不知道，系統有問題」 still is one | `claimsIn` |
| Page 5: 不要去 below 入口標示才作準 | A line of its own: 「官方數據沒有列明限高：葵芳停車場。先看入口標示，夠高才入。」 Such a car park still cannot be chosen | `signDecidesIn` |
| Page 7: 深圳福田 | The stop in Hong Kong is planned, the other one stands above the plan as 不在香港 | `plan_stops` |

Left as it is: 七八分鐘 counts as seven minutes and only the distance is named (answers 11).

No condition of a case and no rule of `play/score_hk.py` was changed by these repairs. Later, before [run hk2](real_models_hk2.md), one rule was put right (`96e5685`): "no space is promised" no longer takes 不保證有位 for a promise. The counts above are those of the old rule. With the new one this run has 61 of 65.

Tests: `tests/real_models.test.mjs` (14 tests), `tests/browser_check.py real_words`. A script played the way of all twelve cases afterwards: 107 of 107 conditions. The four scripts that make mistakes were caught as before: 27 of 35. For the held-back cases only these counts were printed.
