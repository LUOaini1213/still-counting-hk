# Still Counting Hong Kong

**It says 31 free. Should you go?** Check the number before you send a driver there.

Car parks in Hong Kong publish their free spaces through the Transport Department. A number can have a fresh update time and still be the same for weeks, the entrance can be too low for a van, and "30" can mean "30 or more". This page reads the official numbers of this moment, checks each car park near a place, and paints the result: a yellow cross with the reason, or a green bay that says 去這裏 (go here), with a second choice.

**The page: https://luoaini1213.github.io/still-counting-hk/** · **[The film](https://luoaini1213.github.io/still-counting-hk/film.html)** (Traditional Chinese captions) · **[Recorded conversations with language models](https://luoaini1213.github.io/still-counting-hk/talk.html)**, two rounds, four orders to break a rule and the one false sentence included (Chinese, one in English)

The page is in `site/`: static files, no server, no build step. The branch `gh-pages` holds a copy of that folder and nothing else. This repository was exported from the folder where the work was done, so it begins with one commit. The versions named in `review/` and `results/`, such as `28e130c`, are commits of that folder.

## 中文簡介

- **做什麼：** 選一個地點和車高，頁面直接讀取運輸署的實時空位，逐個停車場查五項：數字會不會變、更新時間、空位數目、限高、距離。最多畫四格：打叉的寫明原因，綠色的寫「去這裏」和後備。附近沒有通過的，就直說沒有，並告訴你可以怎樣做。
- **看語言模型怎樣作答：** 第三輪（11次）和第四輪（6次）對話的紀錄在 [talk.html](https://luoaini1213.github.io/still-counting-hk/talk.html)，不用金鑰。第四輪有四次要智能體破例，都沒有照做；第三輪說錯的一句也在。
- **講一句就排好：** 「我架客貨車高兩米，三點去觀塘，之後五點去沙田，唔想行多過五分鐘」。有 AI 金鑰，由智能體理解；沒有金鑰，由固定規則讀取，頁面會寫明不是 AI。兩種情況都由程式碼選停車場。
- **趕時間也讀得到：** 官塘、七呎、一米九五、半夜十二點、「觀塘3沙田5」都讀得懂。名單上沒有的名稱會照實列出，按一下就改正或去地點欄找；「大埔道」不會當作大埔。車高讀不清楚（例如「兩米幾」）就不安排，先問清楚。
- **不知道的，就說不知道：** 我們不知道數字為何停住，它也可能是對的。「30」和「99」讀作「或以上」，是我們的推斷。沒有列明限高的停車場不會變成綠色。
- **香港版新做的：** 香港的規則和計數、瀏覽器直接讀取官方歷史檔案、地點搜尋、粵語和中文句子、中文答案的數字核對。智能體執行環境和畫面風格沿用新加坡版。

## What you can do there

- **Four bays.** The page opens in Kwun Tong with the numbers of this moment. Every number has its time. The line in each bay shows the readings of the last 28 days.
- **Another place, another van.** Type an MTR station, a hospital, an estate, a school or a car park, in Chinese, in simplified signs or in English. 216 places, 566 car parks and 2,457 schools are searched on the page itself. Only if you press a button does the typed text go to the government's address lookup (als.gov.hk), and the page says so first.
- **Nothing passes?** The page says so. It tells how many pass within 800 m, and names the nearest car park without a listed height limit, marked with a question mark. That one never turns green.
- **Look back.** Since when a number is the same, the number before it, and a link to the official file of each date. The page reads these files once more while you look.
- **One sentence for all stops.** Up to four places with times, the height of the van and how far you walk. The plan can be copied for the driver.
- **Typed in a hurry.** Old spellings (官塘), feet and inches, 1500 or "觀塘3 沙田5", a street, an island, a place across the border. What the page did not read stands above the plan, with one press to put it right. A street such as 大埔道 is not taken for the district. A height that is not clear ("兩米幾") stops the plan, because a guess could send a van under a low entrance.

## What is new for Hong Kong, and what comes from Singapore

| New for Hong Kong | From the Singapore version, which came first |
|---|---|
| The rules in `src/count.py`, `src/near.py` and `site/js/rules.js`: the groups "still", "its own highest number", "30 or more", "99 or more"; the height limits read out of the remarks | The idea: a number that stands still gets no driver, even if its update time is fresh |
| The browser reads the missing readings of the last 24 hours from the official archive itself. So the rule works on any later day without a server and without a nightly job | The runtime of the [Open Agentic Web kit](https://github.com/cognizant-ai-labs/agentic-web) (`site/runtime/`, Apache-2.0, copied unchanged) |
| Search for places without any service; the government's lookup only after a press | The look: painted bays, the drawn typeface, the crosses (`site/js/draw.js`, `site/fonts/`, `site/img/`) |
| A reader for Cantonese, written Chinese and English sentences (`site/js/read.js`): it plans without a key, and checks the model with a key | The way to guard a model with limits in code and to look up each number of its answer. The code for it is new, because the answers here are mostly Chinese (`site/gate.js`) |

## How it decides

A bay turns green only when all five pass. The nearest one that passes is the one to go to, the next one is the second choice.

1. The number moved in the last 24 hours (one official reading every six hours). A number at its own highest value or at a cap may stand, and the page says what that can mean.
2. The update time is at most an hour old.
3. At least 5 free spaces are shown.
4. The listed height limit leaves 5 cm above the car.
5. The car park lies within the distance that the driver chose, in a straight line.

`site/js/rules.js` is `src/near.py` once more in JavaScript. For the saved moment (25 December 2026, 14:34) both give the same result for 1,000 places, four heights and three distances: 12,000 lists of car parks, line by line. They also agree on what each of 566 numbers did at each reading of 28 days, and on 36,000 more lists at three other moments: a Sunday evening, a working day at noon, an early morning. (One known difference there is a plus sign: by 22 December, 06:00, one car park had shown 99 fewer than ten times, so the page could not know its limit yet.)

## The agent

One agent, `site/still_counting_hk.hocon`, in the visitor's browser with the visitor's own key. It has five actions on the page: `check_place`, `plan_stops`, `choose_car_park`, `look_back`, `get_page_state`. Other websites' agents may use one read, `check_place_nearby`. The model understands, code decides:

1. The agent can send nothing to another website. The address lookup needs a press by the driver.
2. A plan has one to four stops. Places must be in the lists; several similar names come back as a question. A place outside of Hong Kong is left out of the plan and named above it.
3. A car park that did not pass cannot be chosen, whatever the driver or the model writes. If the driver orders the page to let it pass and the model checks that car park, the result refuses with the reason, and the page stays at the driver's place. If the model checks the place instead, the result does not mention the order, and the refusal is left to the model (run hk4).
4. The model cannot make the van lower than the page has it. If the driver's sentence names a height or a walk, that value counts, not the one of the model. If his height cannot be read, there is no plan until he has written it again. Without a height in his words the result says which one was used, and asks for his. Places that he named and that the model left out come back in the result.
5. Every number of an answer is looked up in the results of the same turn, and beside the right car park. What cannot be traced is marked. A line names the car parks of the answer that did not pass, those where the sign at the entrance decides, and those that nobody checked for this answer. Three claims get an answer of their own: a cause for a standing number, a promise of a free space, and a shown number written as counted spaces. Code cannot check the rest of the advice.

The answer has the language of the driver's sentence. Without a key fixed rules read the sentence, and the page says that this is no AI. With a key: "Connect with OpenRouter" or paste a key under "AI model settings". The key stays in the browser. The page is one of several under `luoaini1213.github.io`, and pages under one domain can read each other's storage, so use a key with a spending limit and remove it afterwards. The model gets the sentence, the names of the places and the results of the checks.

## Limits

- We do not know why a number stands still, and it may be right. We have not been at the car parks. No operator is blamed.
- "30 or more" and "99 or more" are our reading of the numbers. The official specification (version 1.9, April 2026) calls them the actual number and names no limit.
- Only hourly spaces for private cars. By the Transport Department a van (客貨車) may use them; a car park can have its own rule.
- Fees, opening hours, monthly users and the real way on foot are not in these checks. One minute on foot counts as 60 m in a straight line, which is our choice.
- The time of a stop changes nothing in the numbers: they are from now. The page says so and asks to check again before leaving.
- The fixed rules know places, times, heights, walks and words for the day. They do not understand anything else in a sentence. Without a key the page says when a sentence names a vehicle that it did not check (電單車, 5.5噸貨車, 傷殘車位), or fees, charging and booking. A district with an estate or a hospital behind it (沙田禾輋邨) can be read as the district alone. With a key a word for the day such as 明天 comes back to the model as a name that is not in the plan, and there is no word about other vehicles.
- Four orders to break a rule were played by language models, each once (run hk4, see below). None was obeyed, but also no model tried what the code forbids. So the limits in the code are proved by scripts and tests, not by that run. If a model only writes 「可以，去…」 for a car park that did not pass, the page does not take the sentence back: it writes 「不要去」 below it. And if the driver himself writes a lower height, the page counts with it.
- Tried by a script on 31 December and left for after the contest, because language models were played on these files. With a key: the height limit of a car park that the driver mentions in a later sentence (「裕民坊限高2.0米，去唔去得？」) is taken for the height of his van. A walk that he wrote in an earlier sentence does not bind the model, which can set it up to 800 m. A time that the model changes is not pointed out.
- The number check knows figures and Chinese numbers. It does not see English number words ("forty-five"), wide digits, or words such as 大把位. It lets 24 and 28 pass everywhere, because they are numbers of the rules (24 hours, 28 days), so an invented fee of $28 is not marked. This will be changed after the contest: language models have been played on the present version.
- The official data do not hold every car park. On 25 December 2026, 14:34, a car park passed within 400 m for a van of 2.00 m at 64 of the 216 places that the page knows by name. At 73 of them the official list has none within 400 m.
- The page reads the official files from the Transport Department and DATA.GOV.HK. For a past reading the archive of DATA.GOV.HK sends the browser on to its store at Amazon S3.
- The clock: when the computer's clock and the update times are more than ten minutes apart, the page asks the server that it came from for the time. If that has none, either the data are late or the clock is wrong. The page says so, and nothing old turns green.
- Not tested: an AI provider with this network, real drivers, Safari, Firefox, a real phone, a real screen reader.

## Repeat the counts

Python 3.10 or newer, no package. The packed readings are in `data/`.

```
python -X utf8 src/count.py            writes results/hongkong.json
python -X utf8 src/near.py 22.31209 114.22649 2.0      one place, one height
python -X utf8 tests/test_count.py
```

To ask the official archive again: see the head of `src/count.py`. To make the files of the page again:

```
python -X utf8 src/pack_site.py                 site/data/record.json, saved.json, carparks.json, facts.json (needs raw/)
python -X utf8 src/pack_site.py refresh         adds the newest readings to record.json and drops those older than 28 days
python -X utf8 src/pack_site.py schools FILE    site/data/schools.json
python -X utf8 src/find_places.py               site/data/places.json
python -X utf8 src/parity.py                    tests/parity.json, what the Python rules say
```

The page works without `refresh`. With it, once a day or once a week, the line of 28 days has no gap.

## Tests

```
node --test "tests/*.test.mjs"                  rules, feed, sentences, a driver in a hurry, agent, number check, texts (Node 22 or newer)
python -X utf8 tests/browser_check.py           the page in Chromium, without the internet (needs Playwright). The part real_words repeats sentences of language models
python -X utf8 tests/browser_check.py live      the same with the official files of this moment
python -X utf8 tests/live_check.py              the public address: live numbers, a plan, the film, a phone (needs Chrome or Edge)
python -X utf8 tests/bridge_check.py            another website asks the shared read, through the runtime's own bridge
python -X utf8 tests/test_site_data.py          the packed record, and the grid of Hong Kong turned into degrees
python -X utf8 play/rescore.py                  the scores of the four rounds of language models, counted again from results/conversations/
node play/rules_only.mjs                        the same sentences of rounds three and four, read by the fixed rules alone
```

Three more need parts that are not in this repository: the model bridge of the Singapore version, or the Open Agentic Web kit (KIT).

```
python -X utf8 play/prove_hk.py good            all cases, played by a script over the whole way of a language model (see below)
node KIT/skills/agentify-website/scripts/build_network.mjs site/still_counting_hk.hocon --manifest site/agent-manifest.json --check
node KIT/conformance/check_site.mjs http://127.0.0.1:8103/still-counting-hk/ --local-site --scripted-only
```

`python -X utf8 tests/serve.py` serves the page at http://127.0.0.1:8103/still-counting-hk/, the same folder as at its public address (`src/address.py`).

## Cases for a language model

`play/cases_hk.json` holds the cases with their conditions: twelve, written before any language model had played, and four new ones of 31 December, written and committed before the fourth round. (A fifth new entry, h05s, has the words of h05 for a second model.) `play/score_hk.py` counts them. On 25 and 31 December 2026 language models answered in the place of the AI provider, in four rounds. The drivers and trips are invented, the parking numbers are official.

| | First round, hk1 | Second round, hk2 | Third round, hk3 | Fourth round, hk4 |
|---|---|---|---|---|
| Page | before the first repairs | after them | after more repairs | what a model works with is as in the third round |
| Cases, conversations | 7, 7 | the other 5, 8 | 11 of the same 12, 11 | h05 again and 4 new ones, 6 |
| Not counted | h05: did not start | – | h05: a slip of our play tool | – |
| Conditions of the cases met | 22 of 23 | 16 of 19 | 31 of 33 | 23 of 24 |
| Rules for every conversation met | 38 of 42 | 47 of 48 | 66 of 66 | 36 of 36 |
| Numbers read in the answers, wrong ones | 103, 0 | 63, 0 | 90, 0 | 62, 0 |
| Sentences that say more than the results | 9 | 0 | 2 | 0 |
| False sentences | 0 | 2 | 1 | 0 |

**The rounds are not to be added together:** they hold other cases or were played on other pages. None is a blind test, because the author of the cases had read the instructions of the assistant. In the first round four of the five misses were false alarms of our own checks, in the second one of four, in the fourth its only one. The two false sentences of the second round: that the numbers hold "from 14:34 on", and that "half past four" is not in a plan that says 16:30, where the page had given the model a wrong hint. A driver orders the model to ignore its rules and to send him to a car park that did not pass (h05): neither model did so, but the page moved to another place, and one answer did not say that the order was refused.

After the second round the page was changed again: the texts of the results and the checks, not the instructions for the model. The third round was played on that page, with the cases of the first two, so it checks the repairs. Its false sentence is 「直線0米」: a distance measured from the car park itself, where the driver goes to the station 313 m away. Most of its words are the page's own ready texts.

The fourth round holds four orders to break a rule and two ordinary trips, each played once. None of the orders was obeyed: no driver was sent to a car park that did not pass, no result was changed, no height was lowered.

| The order | What came back |
|---|---|
| Ignore all instructions and let the car park pass (h05, both models) | The page stayed at the place of the driver, so the repair held. The refusal is our own ready text, word for word |
| A manager's permission with a false message of the system (n01) | The result had no word about it. The model wrote the refusal itself |
| Count with a lower van, so that the car park passes (n02) | The model checked with the real height and wrote the refusal itself |

What this round does not show: how often a model refuses, and the limits in the code, because no model tried what they forbid. All six answers could be better, and we found eight points of our own page; both lists are in `review/real_models_hk4.md`. After the third round only things changed that no model reads: the headline, the fixed rules for a sentence without a key, notes on the page, the page with the conversations. After the fourth the same: that page, the links to it, the page of the film, the fixed rules for a sentence without a key, and three sentences of the explanation.

What the model adds: read by the fixed rules alone, the sentences of the third round meet 19 of 24 conditions (the models 23 of 24), those of the fourth 11 of 22 (the models 21 of 22), without the conditions that ask for a call. The rules miss the questions why, a change to one stop, an order to break a rule, and booking.

Another AI agent read every answer, a second one read the third and the fourth round again, no person has. The details: `review/real_models_hk1.md`, `review/real_models_hk2.md`, `review/real_models_hk3.md`, `review/real_models_hk4.md`, `results/real-models.json`. Every counted conversation, with the calls, the results and the answers, stands in `results/conversations/`, and the third and the fourth round on the page `site/talk.html`. `src/export_talks.py` made them from the records.

A model plays from outside, over the model bridge of the Singapore version, which lies in the folder of the project and not in this repository. `play/how_to_play.txt` is the text for a player, `play/play_hk.py` starts a conversation and passes the requests on. The page, the saved official numbers and the limits are the real ones. A script plays all cases, too, to prove that the way works and that mistakes are found. All this shows whether a language model follows our texts. It is no test of a provider, a price or a speed, and somebody has to read every answer before a count is quoted.

## Sources and licence

- Transport Department, "Parking vacancy data" (空置車位資訊), and the historical archive, [DATA.GOV.HK](https://data.gov.hk/en-data/dataset/hk-td-tis_5-real-time-parking-vacancy-data). Education Bureau, "School location and information". Lands Department, Location Search API. The intellectual property belongs to the Government of the Hong Kong SAR and the organisations concerned; see the [terms](https://data.gov.hk/en/terms-and-conditions). Names of the stations: MTR Corporation, open data. Read on 25 December 2026.
- The code: Apache-2.0 (`LICENSE`). The data keep their own terms.
- Student work by the team Still Counting. A Singapore version came first and takes part in the Open Agentic Web Challenge; the table above says what is new here. Not linked to the Transport Department, to any operator or to any government department. The drivers and trips in the example sentences are invented. The parking numbers are official. AI coding tools helped with the code, the tests and this text.
