export const dataset = "lmarena-ai/leaderboard-dataset";
export async function read(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw Error(String(r.status));
      return await r.json();
    } catch (e) {
      if (i === 2) throw e;
      console.warn("retry", url, e.message);
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  }
}
export function query(config, params) {
  return read(
    "https://datasets-server.huggingface.co/filter?" +
      new URLSearchParams({ dataset, config, ...params }),
  );
}
const overall = "\"category\"='overall'";
export async function pages(config, date = null, get = query) {
  const rows = [],
    indices = new Set();
  let total,
    published = date;
  do {
    const result = await get(config, {
      split: date ? "full" : "latest",
      where:
        overall +
        (date ? ' AND "leaderboard_publish_date"=\'' + date + "'" : ""),
      length: 100,
      offset: rows.length,
    });
    total ??= result.num_rows_total;
    if (
      !Number.isSafeInteger(total) ||
      total < 1 ||
      result.num_rows_total !== total ||
      result.partial ||
      result.rows.length !== Math.min(total - rows.length, 100)
    )
      throw Error("Incomplete " + config);
    for (const { row: x, row_idx, truncated_cells } of result.rows) {
      published ??= x.leaderboard_publish_date;
      if (
        !Number.isInteger(row_idx) ||
        indices.has(row_idx) ||
        truncated_cells?.length ||
        x.category !== "overall" ||
        x.leaderboard_publish_date !== published ||
        !/^\d{4}-\d\d-\d\d$/.test(published) ||
        new Date(published).toISOString().slice(0, 10) !== published ||
        Date.parse(published) > Date.now() ||
        !x.model_name?.trim() ||
        !x.organization?.trim() ||
        !Number.isInteger(x.rank) ||
        x.rank < 1 ||
        ![x.rating, x.rating_lower, x.rating_upper].every(Number.isFinite) ||
        x.rating_lower > x.rating ||
        x.rating_upper < x.rating ||
        !Number.isInteger(x.vote_count) ||
        x.vote_count < 0
      )
        throw Error("Invalid " + config + " row " + JSON.stringify(x));
      indices.add(row_idx);
      rows.push(x);
    }
  } while (rows.length < total);
  return { date: published, rows };
}
export async function previous(config, date) {
  const r = await query(config, {
    split: "full",
    where: overall + ' AND "leaderboard_publish_date"<\'' + date + "'",
    orderby: '"leaderboard_publish_date" DESC',
    length: 1,
  });
  const prior = r.rows[0]?.row.leaderboard_publish_date;
  if (r.partial || !prior || prior >= date) throw Error("No prior release");
  return pages(config, prior);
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
    ? Number(value.toPrecision(10))
    : null;
}
export function reference(row, models) {
  const org = row.organization.toLowerCase(),
    name = row.model_name.toLowerCase().replaceAll(" ", "-");
  const id = (vendors[org] ?? org) + "/" + name;
  const matches = models.filter(
    (m) => m.id === id && !/[:~]|\b(batch|free)\b/i.test(id),
  );
  if (matches.length !== 1) return {};
  const model = matches[0];
  const input = perMillion(model.pricing?.prompt),
    output = perMillion(model.pricing?.completion);
  return {
    router: id,
    priceInput: input === null ? null : String(input),
    priceOutput: output === null ? null : String(output),
    context:
      Number.isInteger(model.context_length) && model.context_length > 0
        ? String(model.context_length)
        : null,
  };
}
const key = (x) =>
  [x.organization, x.model_name]
    .map((s) => encodeURIComponent(s.trim().toLowerCase()))
    .join("/");
function groups(rows) {
  return Map.groupBy(rows, key);
}
export function build(kind, current, prior, prices) {
  const now = groups(current.rows),
    old = groups(prior?.rows ?? []);
  const models = current.rows.map((x, i) => {
    const base = key(x),
      ambiguous = now.get(base).length > 1;
    const previousRows = old.get(base);
    const last =
      !ambiguous && previousRows?.length === 1 ? previousRows[0].rank : null;
    return {
      id: ambiguous ? base + "/" + kind + "/" + current.date + "/" + i : base,
      name: x.model_name,
      organization: x.organization,
      license: x.license,
      rank: x.rank,
      score: x.rating,
      ci: x.rating_lower.toFixed(1) + "–" + x.rating_upper.toFixed(1),
      votes: x.vote_count,
      change: last === null ? null : last - x.rank,
      priceInput: null,
      priceOutput: null,
      context: null,
      ...(ambiguous ? { ambiguous } : reference(x, prices)),
    };
  });
  return { date: current.date, previousDate: prior?.date ?? null, models };
}
export async function refresh(
  config,
  kind,
  prices,
  old,
  latest = pages,
  history = previous,
) {
  const current = await latest(config);
  if (old && current.date < old.date) throw Error("Regressed " + kind);
  let prior;
  try {
    prior = await history(config, current.date);
  } catch (e) {
    if (old?.date === current.date) throw e;
    console.warn(kind, "history unavailable", e.message);
    if (old)
      prior = {
        date: old.date,
        rows: old.models.map((x) => ({ ...x, model_name: x.name })),
      };
  }
  return build(kind, current, prior, prices);
}
