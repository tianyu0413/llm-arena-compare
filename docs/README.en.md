# LLM Arena Compare

Compare Arena scores, rank changes and API prices for models on your watchlist. Your list stays in this browser.

**[Open the app](https://llm-arena-compare.vercel.app/ "llm-arena-compare.vercel.app")** · [Example][coding] · [简体中文](README.zh-CN.md)

Select **EN** in the header to switch to English.

## Watchlist

On your first visit, use **Sample** to try another group or clear the list. The browser saves your edits, including an empty list.

Press <kbd>/</kbd> or select **Add models** to search by name, provider, alias or OpenRouter route. Combine **Both boards** and **Priced** to find models with two scores and a quote.

Press Enter to add an exact, unique model name or route. For a model family, choose a version and reasoning effort with the arrow keys first. <kbd>Ctrl</kbd> + <kbd>K</kbd> and <kbd>⌘</kbd> + <kbd>K</kbd> also open search.

Click a column heading to sort. Click again to reverse the order and a third time to restore manual order. Pin or move models from the row menu. On phones, **Prices** sorts separately.

Your list, pins, order and visible columns stay in this browser. With local storage disabled, changes last until you reload.

## Comparison

The charts start on **General text** and **Coding**. Select either title to switch boards. **Coverage** of `2 / 6` means two of the six models in this comparison have scores on that board.

Check one model to highlight it in both charts. Check two or more to compare them in selection order. Click the × next to the count to restore the full list.

On phones, swipe either chart to scroll both charts and the model names together. Tap a name with an arrow to jump to its column.

## Score gaps and ranks

Each model keeps its color across charts. Bars show scores and full-board ranks by default. Scores can tie at one decimal place even when ranks differ.

| Where | How to read the gap |
| --- | --- |
| Bar height | The gap from the lowest score in the group. Select a bar to change the reference. |
| Score gap | The leader’s margin over second place. Hover over another model to see how far it trails the leader. |
| To top | The table always uses the highest score in the group. |

With a model as the reference, positive gaps mean higher scores and negative gaps mean lower scores. If that model has no score on a board, the chart uses the group high.

Choose **Group low** under **Bar reference** to reset.

**Rank changes** shows full-board moves and changes in group order. Moving from tenth to eighth shows ↑2. In **Data & methods**, an asterisk by a date marks a saved snapshot that may span several releases.

## Examples

These links leave your watchlist intact. Compare scores within the same board and release. Small gaps may reflect sampling error.

- [Coding and WebDev][coding]. Voters compare programming answers on Coding and generated websites on WebDev. Neither board reports code pass rates.
- [Agent capability and Coding][agent]. Arena’s Agent index measures task performance. It cannot be converted to a success rate.
- [Chinese and General text][chinese]. The Chinese board filters prompts by language.
- [Math and Hard prompts][math]. Hard prompts include topics beyond mathematics.
- [Vision and General text][vision]. Vision covers prompts with images.

## Prices and context

**All boards** shows scores and ranks on eight boards, prices and context limits. Input and output prices are in US dollars per million text tokens. The quoted price and context limit may come from different providers.

Click a price marked **Tiers** or a clock to see rates by input length or time of day. **All boards** marks these prices with an asterisk.

## Sharing and exports

Select **Share** for the full list or check models first to share a subset. Recipients can save the models with **Add all**.

Links preserve the models, boards and reference. For long lists, keep the `#` and everything after it in the URL.

Check models to export CSV, copy Markdown or remove them. On phones, open the three-dot menu next to the count. Exports cover all eight boards for one model or the two visible boards for a group.

The downloaded file, `arena.csv`, includes raw scores, confidence intervals, dates and sources. Counts are sessions for Agent capability and votes elsewhere.

Legacy favorites and `?board=code&models=…` links still work. The `code` key means WebDev. Ambiguous names stay unresolved. Saved models return when they reappear on a board.

## Local development

Use Node.js 22.13 or later and npm. The [repository](../README.md) includes a snapshot, so you can run the app without API keys.

```sh
git clone https://github.com/tianyu0413/llm-arena-compare.git
cd llm-arena-compare
npm ci
npm run dev
```

Open the address printed in your terminal, usually [localhost:3000](http://localhost:3000).

## Data updates

The app reads `data/snapshot.json`. To refresh scores and prices manually, run these commands from the project root.

```sh
npm run snapshot
git diff --stat -- data/snapshot.json
npm test
npm run check
npm start
```

The update checks revisions, dates, page offsets, row counts, duplicates and the price catalog. A failed check leaves the previous snapshot intact. Run `npm run check` to rebuild.

If you need an HTTPS proxy and system certificates, set the proxy environment variables first. On Node.js 24.5 or later, replace `npm run snapshot` with this command.

```sh
node --use-env-proxy --use-system-ca scripts/update.mjs
```

Use [`/api/arena`](https://llm-arena-compare.vercel.app/api/arena) for the full snapshot, [`/api/arena/text`](https://llm-arena-compare.vercel.app/api/arena/text) for General text and [`/api/arena/code`](https://llm-arena-compare.vercel.app/api/arena/code) for WebDev.

If a request fails or returns incomplete or older data, the browser tries its last verified copy. The app flags boards older than seven days.

The [Arena dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) uses [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This project selects categories, matches models and calculates within-board gaps and rank changes. [OpenRouter](https://openrouter.ai/api/v1/models) supplies prices and context limits.

[Data notes](data.md#english-summary) · [Build and test](validation.md#english) · [MIT license](../LICENSE) · [LobeHub Icons](../public/brands/LICENSE) · [Geist font](../public/fonts/OFL.txt)

[chinese]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.6%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Czai%2Fglm-5.3-flash&boards=chinese%2Ctext&ref=low
[coding]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520opus%25204.7%2Cxiaomi%2Fmimo-v2.6-pro%2Czai%2Fglm-5.3-flash%2Cminimax%2Fminimax-m4&boards=coding%2Ccode&ref=low
[agent]: https://llm-arena-compare.vercel.app/?models=anthropic%2Fclaude%2520fable%25205.2%2520%28max%29%2Copenai%2Fgpt-6.3%2520astra%2520%28max%29%2Cgoogle%2Fgemini%25204%2520neon%2520%28xhigh%29%2Cmoonshot%2Fkimi%2520k3.2%2520flash%2520%28max%29&boards=agent%2Ccoding&ref=low
[math]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cdeepseek%2Fdeepseek-v4-pro&boards=math%2Chard&ref=low
[vision]: https://llm-arena-compare.vercel.app/?models=openai%2Fgpt-5.5%2Canthropic%2Fclaude%2520opus%25204.8%2Cgoogle%2Fgemini%25203.1%2520pro%2520preview%2Cmoonshot%2Fkimi%2520k2.6&boards=vision%2Ctext&ref=low
