# LLM Arena Compare

Compare Arena scores, rank changes and API prices for the models on your watchlist. The list stays in your browser.

**[Open the app](https://llm-arena-compare.vercel.app/ "llm-arena-compare.vercel.app")** · [简体中文](../README.md) · [Data notes](data.md#english-summary) · [Build and test](validation.md)

Select **EN** in the header to switch to English.

## Watchlist

Start with the sample models or clear the list. Press <kbd>/</kbd>, <kbd>Ctrl</kbd> + <kbd>K</kbd> or <kbd>⌘</kbd> + <kbd>K</kbd> to search by model, provider, alias or OpenRouter route. Enter adds an exact, unique name or route. For other queries, use the arrow keys to choose a version and effort level, then press Enter.

The browser saves the list, pins, manual order and column settings. Clearing the list leaves it empty. If storage is disabled, changes last until the page closes. Sort a column in either direction, then click again to restore manual order. On phones, **Prices** has its own sort order.

## Comparison

The two charts start on **General text** and **Coding**. Select a chart title to change boards. The picker shows how many models have scores on each board.

| Action | Result |
| --- | --- |
| Hover, focus or check one model | Highlight it across the charts and table |
| Check two or more models | Compare just those models, in selection order |
| Select a bar | Show scores relative to that model |
| Set **Bar reference** to **Group low** | Restore the default charts |
| Open **All boards** | Compare scores on eight boards, prices and context limits |
| Swipe either chart | Scroll the model names and charts together |

The default labels show scores and official ranks. Bar height measures the difference from the lowest score in the group on each board. A zero gap has a colored dot. The charts may use different scales. Compare scores only within a single board and release. Small gaps can reflect sampling error.

The chart lists the leader and its margin over second place. Highlighting another model shows its distance from the leader. **To top** in the table always uses the highest score in the group, even if you change the bar reference. Scores can tie at one decimal place while official ranks differ.

**Rank changes** separates moves on the full leaderboard from changes in order within your list. A positive change means a model moved up. **Data & methods** lists the dates. An asterisk on a comparison date marks an earlier local snapshot that may span several releases.

## Examples

Each link opens a separate comparison using the current snapshot. Your watchlist stays intact.

- [Coding and WebDev][coding] compare preferences for programming answers and generated websites.
- [Agent capability and Coding][agent] show the official capability index alongside coding preferences. Neither measures a task success rate.
- [Chinese and General text][chinese] · [Math and Hard prompts][math] · [Vision and General text][vision]

## Sharing and exports

Links include model IDs, board choices and an optional reference. Long lists use a URL fragment. Visitors can choose **Add all** to save the models.

Check models to export CSV, copy Markdown or remove a group. On narrow screens, open the **…** menu. A single-model export covers all eight boards. Group exports include the two selected boards. CSV also includes raw scores, confidence intervals, votes or Agent session counts, dates and sources.

The app accepts legacy favorites and `?board=code&models=…` links. The `code` key always means WebDev. Ambiguous IDs stay unresolved. A saved model can return if it appears on a later board.

## Local development

Use Node.js 22.13 or later and npm. The repository includes a data snapshot. No API keys are required.

```sh
git clone https://github.com/tianyu0413/llm-arena-compare.git
cd llm-arena-compare
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Data updates

Run `npm run snapshot` to refresh `data/snapshot.json`. Review the diff, run `npm test` and `npm run check`, then restart the app with `npm start`. The update checks the revision, dates, page offsets, totals, duplicates and price catalog before replacing the snapshot. On Node.js 24.5+ with an HTTPS proxy and system trust store, use `node --use-env-proxy --use-system-ca scripts/update.mjs`.

The app serves the bundled snapshot at `/api/arena`. The legacy routes `/api/arena/text` and `/api/arena/code` return General text and WebDev. The client can fall back to its last verified copy on network errors, incomplete responses or older data. Releases older than seven days are flagged.

The [Arena dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) uses [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This project selects categories, matches model identities, and calculates within-board gaps and rank changes. [OpenRouter](https://openrouter.ai/api/v1/models) supplies reference prices in USD per million text tokens and context limits. An asterisk marks tiered or time-dependent prices. The lowest price and maximum context may come from different providers.

[MIT license](../LICENSE) · [LobeHub Icons](../public/brands/LICENSE) · [Geist font](../public/fonts/OFL.txt)

[chinese]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.6%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Czai%2Fglm-5.3-flash&boards=chinese%2Ctext&ref=low
[coding]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520opus%25204.7%2Cxiaomi%2Fmimo-v2.6-pro%2Czai%2Fglm-5.3-flash%2Cminimax%2Fminimax-m4&boards=coding%2Ccode&ref=low
[agent]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520fable%25205.2%2520%28max%29%2Copenai%2Fgpt-6.3%2520astra%2520%28max%29%2Cgoogle%2Fgemini%25204%2520neon%2520%28xhigh%29%2Cmoonshot%2Fkimi%2520k3.2%2520flash%2520%28max%29&boards=agent%2Ccoding&ref=low
[math]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cdeepseek%2Fdeepseek-v4-pro&boards=math%2Chard&ref=low
[vision]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cmoonshot%2Fkimi%2520k2.6&boards=vision%2Ctext&ref=low
