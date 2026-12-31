# Contributing

Thanks for your interest in improving LLM Arena Compare.

## Local Development

Requirements:

- Node.js `>=22.13.0`
- npm

Install dependencies:

```bash
npm ci
```

Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Checks Before Opening a PR

Run:

```bash
npm run check
```

This executes ESLint and a production Next.js build.

## Project Notes

- The snapshot script reads the Arena dataset on Hugging Face and OpenRouter public models.
- Do not add private API calls or credentials.
- Keep the default UI language as Chinese and preserve the English language switcher.
- If the dataset changes, update scripts/source.mjs and run npm test before updating the snapshot.

## Commit Style

Use short, descriptive commit messages, for example:

```text
Improve empty search state
Add bilingual README links
Validate Arena release dates
```
