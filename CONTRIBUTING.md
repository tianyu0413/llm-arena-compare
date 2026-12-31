# Contributing to LLM Arena Compare

Use Node.js 24 or 22.13+ and npm. Install with `npm ci`, start the local app with `npm run dev` and open [localhost:3000](http://localhost:3000).

## Before submitting changes

Run `npm test` and `npm run check` for the logic tests, ESLint, type checking and production build. For user-facing changes, start that build with `npm start` and run `npm run test:browser` in another terminal with a local Chromium executable. See [validation](docs/validation.md) for flags and a list of visual checks.

- Keep the Chinese default and the English translation in sync. Check both themes, narrow viewports, keyboard navigation and touch.
- Test saved settings and old shared links after changing names, dimensions, selections or persistence keys. The legacy `code` key identifies WebDev.
- Keep the app usable from the bundled snapshot without credentials. Refresh it separately from routine UI changes and check the diff against the [data notes](docs/data.md#english-summary).
- When adding a price mapping, verify the exact provider, release, effort, route, tier and units. If the identity is ambiguous, keep the data missing. Record the evidence in the tests.
- Use short commit messages that describe the change, such as `Validate Arena release dates` or `Keep mobile chart columns aligned`.
