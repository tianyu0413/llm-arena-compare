import sources from "../data/boards.json" with { type: "json" };
import aliases from "../data/router-aliases.json" with { type: "json" };
import { isDate, validTimeRates } from "../lib/arena.ts";

export const dataset = "lmarena-ai/leaderboard-dataset";
export const routerUrl = "https://openrouter.ai/api/v1/models";

export async function read(
  url,
  { request = fetch, timeout = 30000, attempts = 3, revision = false } = {},
) {
  for (let i = 1; ; i++) {
    try {
      const r = await request(url, { signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw Error(String(r.status));
      const data = await r.json();
      return revision
        ? { ...data, revision: r.headers.get("x-revision") }
        : data;
    } catch (e) {
      if (i >= attempts) throw e;
      console.warn("retry", url, e.message);
      await new Promise((resolve) => setTimeout(resolve, 1200 * i));
    }
  }
}

export function query(config, params) {
  return read(
    "https://datasets-server.huggingface.co/filter?" +
      new URLSearchParams({ dataset, config, ...params }),
    { revision: true },
  );
}

// Pin the entire run, including historical pages, to one version of the dataset.
// A revision mismatch must never be treated as a recoverable history timeout.
class RevisionError extends Error {}
export function consistentSource(get = query) {
  let revision;
  return async (config, params) => {
    const page = await get(config, params);
    revision ??= page.revision;
    if (!/^[0-9a-f]{40}$/.test(revision) || page.revision !== revision)
      throw new RevisionError("Missing or changed Hugging Face revision");
    return page;
  };
}

function validDate(date) {
  return isDate(date) && Date.parse(date) <= Date.now();
}

const where = (category) => '"category"=\'' + category + "'";
export async function pages(
  config,
  date = null,
  get = query,
  category = "overall",
) {
  const rows = [],
    indices = new Set();
  let total,
    published = date,
    revision;
  do {
    const result = await get(config, {
      split: date ? "full" : "latest",
      where:
        where(category) +
        (date ? ' AND "leaderboard_publish_date"=\'' + date + "'" : ""),
      length: 100,
      offset: rows.length,
    });
    if (!rows.length) revision = result.revision;
    if (result.revision !== revision)
      throw new RevisionError("Revision changed during pagination");
    total ??= result.num_rows_total;
    if (
      !Number.isSafeInteger(total) ||
      total < 1 ||
      result.num_rows_total !== total ||
      result.partial ||
      !Array.isArray(result.rows) ||
      result.rows.length !== Math.min(total - rows.length, 100)
    )
      throw Error("Incomplete " + config + "/" + category);
    for (const { row: raw, row_idx, truncated_cells } of result.rows) {
      // Agent reports a capability index and sessions, not battle votes.
      const agent = config === sources.agent.config;
      const x = agent
        ? {
            ...raw,
            rating: raw.index_score,
            rating_lower: raw.index_score_ci_lower,
            rating_upper: raw.index_score_ci_upper,
            vote_count: null,
          }
        : raw;
      published ??= x.leaderboard_publish_date;
      if (
        !Number.isSafeInteger(row_idx) ||
        row_idx < 0 ||
        indices.has(row_idx) ||
        truncated_cells?.length ||
        x.category !== category ||
        x.leaderboard_publish_date !== published ||
        !validDate(published) ||
        !x.model_name?.trim() ||
        !x.organization?.trim() ||
        !Number.isSafeInteger(x.rank) ||
        x.rank < 1 ||
        x.rank > total ||
        (agent &&
          (!Number.isSafeInteger(x.session_count) || x.session_count < 1)) ||
        ![x.rating, x.rating_lower, x.rating_upper].every(Number.isFinite) ||
        x.rating_lower > x.rating ||
        x.rating_upper < x.rating ||
        (x.vote_count !== null &&
          (!Number.isSafeInteger(x.vote_count) || x.vote_count < 0))
      )
        throw Error("Invalid " + config + "/" + category + " row " + row_idx);
      indices.add(row_idx);
      rows.push(x);
    }
  } while (rows.length < total);
  return { date: published, rows, revision };
}

export async function previous(
  config,
  date,
  get = query,
  category = "overall",
) {
  const r = await get(config, {
    split: "full",
    where: where(category) + ' AND "leaderboard_publish_date"<\'' + date + "'",
    orderby: '"leaderboard_publish_date" DESC',
    length: 1,
  });
  const first = r.rows[0];
  const prior = first?.row.leaderboard_publish_date;
  if (
    r.partial ||
    first?.truncated_cells?.length ||
    first?.row.category !== category ||
    !validDate(prior) ||
    prior >= date
  )
    throw Error("No complete prior release");
  return pages(config, prior, get, category);
}

const vendors = {
  alibaba: "qwen",
  moonshot: "moonshotai",
  zai: "z-ai",
  xai: "x-ai",
  mistral: "mistralai",
};

function perMillion(raw) {
  if (typeof raw !== "string" || !/^\d+(\.\d+)?(e-?\d+)?$/i.test(raw))
    return null;
  const value = Number(raw) * 1e6;
  return Number.isFinite(value) && value > 0
    ? String(Number(value.toPrecision(10)))
    : null;
}

// Only display simple conditions. An unfamiliar condition may further
// restrict the price, so it must never become an unconditional quote.
const priceKeys = new Set([
  "prompt",
  "completion",
  "audio",
  "input_audio_cache",
  "input_cache_read",
  "input_cache_write",
  "input_cache_write_1h",
]);
function limitedTo(entry, ...conditions) {
  return Object.keys(entry).every(
    (key) => priceKeys.has(key) || conditions.includes(key),
  );
}

function tiers(overrides) {
  if (!Array.isArray(overrides)) return [];
  const candidates = overrides.filter(
    (x) =>
      Number.isSafeInteger(x?.min_prompt_tokens) &&
      x.min_prompt_tokens > 0 &&
      limitedTo(x, "min_prompt_tokens"),
  );
  return candidates
    .flatMap((x) => {
      const minPromptTokens = x.min_prompt_tokens;
      if (
        candidates.filter((t) => t.min_prompt_tokens === minPromptTokens)
          .length !== 1
      )
        return [];
      const priceInput = perMillion(x.prompt),
        priceOutput = perMillion(x.completion);
      return priceInput || priceOutput
        ? [{ minPromptTokens, priceInput, priceOutput }]
        : [];
    })
    .sort((a, b) => a.minPromptTokens - b.minPromptTokens);
}

// OpenRouter uses an HHMM number in UTC, not minutes or local clock time.
function utcClock(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 2359) return null;
  const digits = String(value).padStart(4, "0");
  return digits.slice(0, 2) + ":" + digits.slice(2);
}

function dailyRates(overrides) {
  if (!Array.isArray(overrides)) return [];
  const rates = [];
  for (const entry of overrides) {
    if (!entry || !Object.keys(entry).some((k) => k.startsWith("utc_")))
      continue;
    // Weekdays, mixed conditions and overlapping windows require precedence
    // logic. Omit the whole schedule instead of advertising a partial day.
    if (!limitedTo(entry, "utc_start", "utc_end")) return [];
    const utcStart = utcClock(entry.utc_start);
    const utcEnd = utcClock(entry.utc_end);
    if (!utcStart || !utcEnd) return [];
    rates.push({
      utcStart,
      utcEnd,
      priceInput: perMillion(entry.prompt),
      priceOutput: perMillion(entry.completion),
    });
  }
  rates.sort((a, b) => a.utcStart.localeCompare(b.utcStart));
  return validTimeRates(rates) ? rates : [];
}

export function reference(row, models) {
  const org = row.organization.toLowerCase(),
    name = row.model_name.toLowerCase().replaceAll(" ", "-");
  const standard = (vendors[org] ?? org) + "/" + name;
  // Reviewed route spellings are exact, including version and release tags.
  // A renamed alias, new direct alternative or canonical drift needs review.
  const alias = aliases[org + "/" + row.model_name];
  const matches = models.filter(
    (m) => m.id === standard || (alias && m.id === alias.id),
  );
  if (matches.length !== 1) return {};
  const model = matches[0],
    id = model.id;
  if (/[:~]|\b(batch|free|latest)\b/i.test(id)) return {};
  if (
    alias &&
    (id !== alias.id ||
      model.canonical_slug !== (alias.canonical ?? alias.id) ||
      (alias.hf && model.hugging_face_id !== alias.hf))
  )
    return {};
  if (
    model.architecture?.output_modalities &&
    !model.architecture.output_modalities.includes("text")
  )
    return {};
  const expiry = model.expiration_date;
  if (
    model.alias_target ||
    (expiry != null && (!isDate(expiry) || Date.parse(expiry) <= Date.now()))
  )
    return {};
  const priceTiers = tiers(model.pricing?.overrides);
  const timeRates = dailyRates(model.pricing?.overrides);
  return {
    router: id,
    ...(expiry ? { routerExpiry: expiry } : {}),
    priceInput: perMillion(model.pricing?.prompt),
    priceOutput: perMillion(model.pricing?.completion),
    context:
      Number.isSafeInteger(model.context_length) && model.context_length > 0
        ? String(model.context_length)
        : null,
    ...(priceTiers.length ? { priceTiers } : {}),
    ...(timeRates.length ? { timeRates } : {}),
  };
}

const key = (x) =>
  [x.organization, x.model_name]
    .map((s) => encodeURIComponent(s.trim().toLowerCase()))
    .join("/");

export function build(
  kind,
  current,
  prior,
  prices,
  historySource = prior ? "full" : null,
) {
  const now = Map.groupBy(current.rows, key),
    old = Map.groupBy(prior?.rows ?? [], key);
  const models = current.rows.map((x, i) => {
    const base = key(x),
      ambiguous = now.get(base).length > 1;
    const previousRows = old.get(base);
    const last =
      !ambiguous && previousRows?.length === 1 && !previousRows[0].ambiguous
        ? previousRows[0].rank
        : null;
    return {
      id: ambiguous ? base + "/" + kind + "/" + current.date + "/" + i : base,
      name: x.model_name,
      organization: x.organization,
      license: x.license ?? "",
      rank: x.rank,
      score: x.rating,
      ci: x.rating_lower.toFixed(1) + "–" + x.rating_upper.toFixed(1),
      votes: x.vote_count,
      ...(kind === "agent" ? { sessions: x.session_count } : {}),
      change: last === null ? null : last - x.rank,
      priceInput: null,
      priceOutput: null,
      context: null,
      ...(ambiguous ? { ambiguous } : reference(x, prices)),
    };
  });
  return {
    date: current.date,
    previousDate: prior?.date ?? null,
    historySource,
    models,
    revision: current.revision,
  };
}

export async function refresh(
  config,
  kind,
  prices,
  old,
  latest = pages,
  history = previous,
  get = query,
) {
  const { category } = sources[kind];
  const current = await latest(config, null, get, category);
  if (
    old &&
    (current.date < old.date ||
      (current.date === old.date && current.rows.length < old.models.length))
  )
    throw Error("Regressed " + kind);
  let prior, historySource;
  try {
    prior = await history(config, current.date, get, category);
    // A lagging full split can otherwise silently skip a known release.
    const known = old?.date === current.date ? old.previousDate : old?.date;
    if (
      !prior.rows.some((m) => m.rank === 1) ||
      (known && prior.date < known) ||
      (prior.date === old?.date && prior.rows.length < old.models.length)
    )
      throw Error("Incomplete or regressed history " + kind);
    historySource = "full";
  } catch (e) {
    if (e instanceof RevisionError || old?.date === current.date) throw e;
    console.warn(kind, "history unavailable", e.message);
    if (old && validDate(old.date) && old.date < current.date) {
      historySource = "snapshot";
      prior = {
        date: old.date,
        rows: old.models.map((x) => ({ ...x, model_name: x.name })),
      };
    }
  }
  return build(kind, current, prior, prices, historySource);
}
