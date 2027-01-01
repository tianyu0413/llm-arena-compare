# LLM Arena Compare

[Open the live app ↗](https://llm-arena-compare.vercel.app/) · [简体中文](../README.md) · [Data and methodology](data.md#english-summary) · [Checks](validation.md)

I kept looking up the same models every time I switched Arena boards. Now each model has a column. Read down it to see how the same model fares on two tasks, or click its bar to compare everything else to it.

The site opens in Chinese. Choose **EN** in the header to switch languages.

## Read a comparison

- Start with the sample group, switch examples or clear it. Add models by name, provider, alias or exact OpenRouter route. Press `/`, `Ctrl+K` or `⌘K` to search. For a unique full name or route, press Enter to add it directly. Other searches first focus a candidate, even if there is only one result. Use the arrow keys to inspect the version and effort, then press Enter to add the model. The list stays empty after you clear it.
- New lists start with **General text** and **Coding**. Select either heading to see coverage and change boards. The other choices are Agent capability, Math, Chinese, Hard prompts, Vision and WebDev. Try **Agent capability · Coding** in the sample lists to compare four configurations on both boards. Coding measures preferences on programming questions. WebDev compares generated web experiences. Neither is an execution pass rate.
- Both boards use the same columns and colors. Swipe either row to move both. If the leader is off screen, tap the arrow next to its name. The bars start at zero **difference**, initially measured from the lowest score on each board. Pick a bar or change **Bar reference** for a different reference. Labels retain the score and official rank. The two scales can differ. Compare gaps within a board. Even the highest displayed score can be a near tie. The headline shows the gap between the two highest displayed scores. Hover, focus or check a single model to see how far it trails the highest score on each board. Changing the bar reference leaves these readouts unchanged.
- **All boards** shows leaders and gaps across eight rows, plus input price, output price and context. Two models appear side by side. With three or more, switch between **Leaders** and **Table**. Prices marked with an asterisk have conditions for long prompts or UTC time windows. Open the conditions from the bottom of the comparison. Check input and output separately.
- Open **Rank changes** to distinguish changes in the whole leaderboard from pairs that switched order in your list. Subtract the current rank from the rank on the comparison date. A positive change means an improvement. A dash indicates missing information. **Data & methods** shows the comparison date, normally the previous release. An asterisk marks a local snapshot that may span more than one release.

## Read gaps at a glance

The chart header pairs the leading model with its margin over second place. **To top** in the table compares each displayed score to the highest score in the same group on that board. A value of −10.8 means 10.8 points behind. Select two or more models to limit gaps to those rows. On mobile, expand a model for rank and movement. Models tied to one decimal place can have different official ranks.

## Keep a list, compare a subset

Adding, pinning and moving models updates the saved watchlist. Sort by a column, reverse the direction and then return to manual order. Configure visible metrics and optional votes. On phones, sorting in **Prices** is temporary. The original order returns in **Details**.

Check a single model to highlight it and open its profile. If its bars are off screen, **Locate** moves both boards to its column. From the second check onward the charts and comparisons use just those picks, in selection order. Sorting the table leaves the chart columns in place. The saved watchlist remains intact. Share the selection, export CSV, copy Markdown or remove the checked rows. On narrow screens the extra actions are under **…**. Single-model exports include all eight boards. Multi-model exports cover the two active boards. CSV also keeps the raw scores, confidence intervals, votes or Agent sessions, release dates and source.

Preferences and model IDs live in this browser. No account or database is needed. If local storage is blocked the app keeps changes for the current session and displays a warning. Old favorites and `?board=code&models=…` URLs remain supported. The legacy `code` key always means WebDev. An ambiguous old name cannot select an arbitrary release. A missing saved ID can be restored if it returns.

Shared comparisons open separately. The visitor can choose **Add all** to save models. A link contains IDs, board choices and an optional reference. Long groups use a URL fragment. The recipient sees their available snapshot. Share links only with people who should see the named models.

## Run locally

Use Node 24 or Node 22.13+ with npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). See [validation](validation.md) for production builds, the local Chromium suite, optional screenshots and failure tests.

## Update the data

The app serves a checked-in snapshot at `/api/arena`. The compatibility routes `/api/arena/text` and `/api/arena/code` serve General text and WebDev. The browser validates responses and uses the last good local copy if a refresh fails or would move data backwards. On slow connections a returning visitor with a saved list can see the verified copy while the update is in progress. The initial import of old favorites and shared links waits for the response or fallback. Releases older than seven days are flagged. Open tabs recheck age and announced route expirations at a UTC date change and when resumed.

Run `npm run snapshot` manually to refresh from the public sources. Review the diff, run all checks, rebuild and restart the local app. A configured HTTPS proxy on Node 24.5+ can be used with `node --use-env-proxy --use-system-ca scripts/update.mjs`. No credentials or scheduled job are required. The updater checks the dataset revision, publication dates, page positions, row totals, duplicates, valid fields and price catalog completeness before an atomic write.

- [Arena leaderboard dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This project filters published categories, normalizes model identities, calculates within-board gaps and dated rank changes, and attaches separate price data. Agent uses the official overall capability index. Other boards estimate human preferences. The categories overlap and have different samples. The app does not calculate a combined score.
- [OpenRouter models](https://openrouter.ai/api/v1/models) supply USD per million input and output text tokens and the catalog context limit. The quoted price and the maximum context may come from different providers. An unverified version, effort or route has no quote. Free and batch offers are excluded. [Matching rules and constraints](data.md).
- Source code is [MIT](../LICENSE). Model marks come from [LobeHub Icons](https://github.com/lobehub/lobe-icons) under [MIT](../public/brands/LICENSE). [Geist](../public/fonts/OFL.txt) is distributed under the SIL Open Font License.
