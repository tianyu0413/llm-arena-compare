import sources from "../data/boards.json" with { type: "json" };

export type Kind = keyof typeof sources;
export const kinds = Object.keys(sources) as Kind[];

type TokenPrices = {
  priceInput: string | null;
  priceOutput: string | null;
};

export type PriceTier = TokenPrices & {
  /** OpenRouter applies this tier strictly above the threshold. */
  minPromptTokens: number;
};

export type TimeRate = TokenPrices & {
  /** Daily UTC [start, end) in HH:MM. A smaller end wraps past midnight. */
  utcStart: string;
  utcEnd: string;
};

type Identity = TokenPrices & {
  id: string;
  name: string;
  organization: string;
  license: string;
  context: string | null;
  router?: string;
  /** Stop displaying the route on this UTC date, even from an older cache. */
  routerExpiry?: string;
  priceTiers?: PriceTier[];
  timeRates?: TimeRate[];
  ambiguous?: boolean;
};

export type Model = Identity & {
  rank: number;
  score: number;
  ci: string;
  votes: number | null;
  sessions?: number;
  change: number | null;
};

export type Board = {
  date: string;
  previousDate: string | null;
  historySource: "full" | "snapshot" | null;
  models: Model[];
  stale: boolean;
  fetchedAt: string;
  config: string;
  category: string;
  revision: string;
};

function check(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid Arena snapshot");
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

function price(value: unknown) {
  return (
    value === null ||
    (typeof value === "string" &&
      /^\d+(\.\d+)?(e-?\d+)?$/i.test(value) &&
      Number.isFinite(Number(value)) &&
      Number(value) > 0)
  );
}

function clock(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function pricedRule(rule: unknown, ...conditions: string[]) {
  return (
    record(rule) &&
    Object.keys(rule).every(
      (k) =>
        k === "priceInput" || k === "priceOutput" || conditions.includes(k),
    ) &&
    price(rule.priceInput) &&
    price(rule.priceOutput) &&
    Boolean(rule.priceInput || rule.priceOutput)
  );
}

// The producer and the cache decoder both reject an overlapping schedule.
// Adjacent windows may share an endpoint. At most the last can wrap.
export function validTimeRates(rates: unknown): rates is TimeRate[] {
  if (!Array.isArray(rates) || !rates.length) return false;
  let previousEnd = "00:00";
  for (const [i, rate] of rates.entries()) {
    if (
      !pricedRule(rate, "utcStart", "utcEnd") ||
      !clock(rate.utcStart) ||
      !clock(rate.utcEnd) ||
      rate.utcStart < previousEnd ||
      rate.utcStart === rate.utcEnd
    )
      return false;
    if (rate.utcEnd < rate.utcStart)
      return i === rates.length - 1 && rate.utcEnd <= rates[0].utcStart;
    previousEnd = rate.utcEnd;
  }
  return true;
}

function identity(m: unknown): Identity {
  check(
    record(m) &&
      typeof m.id === "string" &&
      m.id.length &&
      typeof m.organization === "string" &&
      m.organization.trim() &&
      typeof m.name === "string" &&
      m.name.trim() &&
      typeof m.license === "string" &&
      price(m.priceInput) &&
      price(m.priceOutput) &&
      (m.context === null ||
        (typeof m.context === "string" &&
          /^[1-9]\d*$/.test(m.context) &&
          Number.isSafeInteger(+m.context))) &&
      (m.router === undefined ||
        (typeof m.router === "string" &&
          /^[\w.-]+\/[\w.+-]+$/.test(m.router))) &&
      (m.routerExpiry === undefined || (m.router && isDate(m.routerExpiry))) &&
      (m.ambiguous === undefined || (m.ambiguous === true && !m.router)) &&
      (m.router ||
        (!m.priceInput &&
          !m.priceOutput &&
          !m.context &&
          !m.priceTiers &&
          !m.timeRates)),
  );
  const prefix = [m.organization, m.name]
    .map((s) => encodeURIComponent(s.trim().toLowerCase()))
    .join("/");
  check(m.id === prefix || (m.ambiguous && m.id.startsWith(prefix + "/")));
  if (m.timeRates !== undefined) check(validTimeRates(m.timeRates));
  if (m.priceTiers !== undefined) {
    check(Array.isArray(m.priceTiers) && m.priceTiers.length);
    let last = 0;
    for (const tier of m.priceTiers) {
      check(
        pricedRule(tier, "minPromptTokens") &&
          typeof tier.minPromptTokens === "number" &&
          Number.isSafeInteger(tier.minPromptTokens) &&
          tier.minPromptTokens > last,
      );
      last = tier.minPromptTokens;
    }
  }
  return m as Identity;
}

// The snapshot stores the original score and bounds formatted to one
// decimal place. Apply the producer's rounding before checking containment,
// including negative scores and intervals that round to a single value.
function withinInterval(score: number, ci: unknown) {
  if (typeof ci !== "string" || !/^-?\d+\.\d–-?\d+\.\d$/.test(ci)) return false;
  const tenths = (value: string) => Number(value.replace(".", ""));
  const [lower, upper] = ci.split("–").map(tenths);
  const estimate = tenths(score.toFixed(1));
  return (
    Number.isSafeInteger(lower) &&
    Number.isSafeInteger(upper) &&
    lower <= estimate &&
    estimate <= upper
  );
}

// A malformed response must never replace the client's last valid cache.
// The same decoder handles the network, offline storage and legacy API routes.
export function decodeSnapshot(
  raw: unknown,
  now = Date.now(),
): Record<Kind, Board> {
  check(
    record(raw) &&
      raw.schema === 1 &&
      raw.dataset === "lmarena-ai/leaderboard-dataset" &&
      raw.split === "latest" &&
      typeof raw.revision === "string" &&
      /^[0-9a-f]{40}$/.test(raw.revision) &&
      typeof raw.fetchedAt === "string" &&
      Number.isFinite(Date.parse(raw.fetchedAt)) &&
      new Date(raw.fetchedAt).toISOString() === raw.fetchedAt &&
      Array.isArray(raw.catalog) &&
      raw.catalog.length &&
      record(raw.boards),
  );
  const catalog = raw.catalog.map(identity);
  check(new Set(catalog.map((m) => m.id)).size === catalog.length);
  // Match the producer before removing expired quotes. A valid older
  // snapshot can still provide scores after its last route expires.
  check(catalog.some((m) => m.priceInput && m.priceOutput));
  const routes = catalog.filter((m) => m.router).map((m) => m.router);
  check(new Set(routes).size === routes.length);
  // Verify every raw identity first. Leave the historical file untouched.
  for (const [i, m] of catalog.entries()) {
    if (!m.routerExpiry || Date.parse(m.routerExpiry) > now) continue;
    const { id, name, organization, license } = m;
    catalog[i] = {
      id,
      name,
      organization,
      license,
      priceInput: null,
      priceOutput: null,
      context: null,
    };
  }
  const boards = {} as Record<Kind, Board>;
  const used = new Set<number>();
  for (const kind of kinds) {
    const b = raw.boards[kind];
    check(
      record(b) &&
        b.config === sources[kind].config &&
        b.category === sources[kind].category &&
        isDate(b.date) &&
        b.date <= raw.fetchedAt.slice(0, 10) &&
        (b.previousDate === null
          ? b.historySource === null
          : isDate(b.previousDate) &&
            b.previousDate < b.date &&
            (b.historySource === "full" || b.historySource === "snapshot")) &&
        Array.isArray(b.rows) &&
        b.rows.length &&
        b.rows.length === b.count,
    );
    const seen = new Set<number>();
    const models: Model[] = [];
    for (const row of b.rows) {
      check(Array.isArray(row) && row.length === (kind === "agent" ? 7 : 6));
      const [index, rank, score, ci, votes, change, sessions] = row;
      check(
        Number.isSafeInteger(index) &&
          catalog[index] &&
          !seen.has(index) &&
          (!catalog[index].ambiguous || !used.has(index)) &&
          Number.isSafeInteger(rank) &&
          rank > 0 &&
          rank <= b.rows.length &&
          Number.isFinite(score) &&
          withinInterval(score, ci) &&
          (kind !== "agent" ||
            (votes === null &&
              Number.isSafeInteger(sessions) &&
              sessions > 0)) &&
          (votes === null || (Number.isSafeInteger(votes) && votes >= 0)) &&
          (change === null ||
            (b.previousDate &&
              !catalog[index].ambiguous &&
              Number.isSafeInteger(change) &&
              Number.isSafeInteger(rank + change) &&
              rank + change > 0)),
      );
      seen.add(index);
      used.add(index);
      models.push({
        ...catalog[index],
        rank,
        score,
        ci,
        votes,
        change,
        ...(kind === "agent" ? { sessions } : {}),
      });
    }
    check(models.some((m) => m.rank === 1));
    boards[kind] = {
      config: sources[kind].config,
      category: sources[kind].category,
      date: b.date,
      previousDate: b.previousDate as Board["previousDate"],
      historySource: b.historySource as Board["historySource"],
      stale: Math.floor((now - Date.parse(b.date)) / 86400000) > 7,
      fetchedAt: raw.fetchedAt,
      revision: raw.revision,
      models,
    };
  }
  check(used.size === catalog.length);
  return boards;
}
