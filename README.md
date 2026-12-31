# LLM Arena Compare v0.2

[简体中文](docs/README.zh-CN.md)

A browser-local model watchlist built with Next.js, React, TypeScript and Tailwind. Compare style-controlled Text and **WebDev (web development only)** side by side. Chinese is the default. The header switches language and light, dark or system appearance.

## Using the watchlist

- Start with eight examples or remove them all. Search by model, provider or alias and toggle multiple entries in one dialog. The list, pinned rows and column preferences stay in this browser's local storage. Clearing the list persists.
- Row menus pin or move a model within its group. Click a header to sort, reverse and return to manual order. On narrow screens use the sort menu and tap a model for details. Enable votes under Columns.
- The home page shows vertical score bars for your watchlist or just the checked models. Colors match across boards. Each board uses its own labelled, zoomed scale. Gaps are in points from the highest visible score. Open Compare to change the reference.
- Checkboxes are temporary. Compare, share, export CSV, copy Markdown or remove only those rows. Shared URLs open a separate comparison. Explicitly add models to keep them. Links carry IDs, so metrics reflect the recipient's snapshot.
- Old favorites and `?board=code&models=...` links resolve where the old name slug is unique. Missing or ambiguous IDs are skipped. There is no ten-model limit. No accounts, database or credentials.

## Local development

Use Node.js 24 or 22.13+ and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For production checks run `npm test`, `npm run check` (ESLint and Next.js build including TypeScript), then `npm start`. With that server running, run `npm run test:browser` in another shell. The test uses Playwright Core with a local Chromium executable. Set `CHROMIUM` to override /usr/bin/chromium, `BASE_URL` to override http://127.0.0.1:3000 and optionally `SHOTS` to a screenshot directory outside the repository. Browser assertions use the checked-in release and its example models.

## Snapshot maintenance and attribution

Run `npm run snapshot` manually when updating the data, then inspect the changes, rerun checks and restart the rebuilt app. On a Node 24 host requiring a configured HTTPS proxy and system trust store, use `node --use-env-proxy --use-system-ca scripts/update.mjs`. No scheduled update is enabled. A daily manual check is sufficient for typical use.

- [Arena leaderboard dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The script filters latest overall rows for text_style_control and webdev, up to 100 per request. It checks totals, indices, dates, metrics and truncation before replacing data/snapshot.json atomically. Failed refreshes exit nonzero and leave the last good file available. Both API routes (/api/arena/text and /api/arena/code) read the bundled snapshot offline and flag releases older than seven days.
- Changes use previous rank minus current rank, independently per board. The latest strictly earlier overall publication comes from the full split. A previous valid local release may be used when history is unavailable. Dates are displayed in Data sources. ▲ means improvement, ▼ decline, · unchanged and — missing. The table rounds scores. Confidence bounds remain in API responses and exports.
- Joins use case-insensitive provider and full model name, preserving version, punctuation and effort. Ambiguous rows receive release-specific IDs and no inferred history or prices. This deliberately limits continuity across renames.
- [OpenRouter models](https://openrouter.ai/api/v1/models) supply reference USD per million input/output tokens and context in tokens. Only exact vendor/model IDs after explicit provider aliases and space-to-hyphen normalization qualify. Variant routes, free/batch prices and nonpositive or unknown quotes are omitted. These are indicative prices only.
- Model icons from [LobeHub Icons](https://github.com/lobehub/lobe-icons) under [MIT](public/brands/LICENSE). Source code is [MIT](LICENSE).
