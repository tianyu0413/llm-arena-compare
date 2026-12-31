import sources from "../data/boards.json" with { type: "json" };

export type Kind = keyof typeof sources;
export const kinds = Object.keys(sources) as Kind[];

export type PriceTier = {
  minPromptTokens: number;
  priceInput: string | null;
  priceOutput: string | null;
};

type Identity = {
  id: string;
  name: string;
  organization: string;
  license: string;
  priceInput: string | null;
  priceOutput: string | null;
  context: string | null;
  router?: string;
  priceTiers?: PriceTier[];
  ambiguous?: boolean;
};

export type Model = Identity & {
  rank: number;
  score: number;
  ci: string;
  votes: number | null;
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

function isDate(value: unknown): value is string {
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
      (m.ambiguous === undefined || (m.ambiguous === true && !m.router)) &&
      (m.router ||
        (!m.priceInput && !m.priceOutput && !m.context && !m.priceTiers)),
  );
  const prefix = [m.organization, m.name]
    .map((s) => encodeURIComponent(s.trim().toLowerCase()))
    .join("/");
  check(m.id === prefix || (m.ambiguous && m.id.startsWith(prefix + "/")));
  if (m.priceTiers !== undefined) {
    check(Array.isArray(m.priceTiers));
    let last = 0;
    for (const tier of m.priceTiers) {
      check(
        record(tier) &&
          typeof tier.minPromptTokens === "number" &&
          Number.isSafeInteger(tier.minPromptTokens) &&
          tier.minPromptTokens > last &&
          price(tier.priceInput) &&
          price(tier.priceOutput) &&
          (tier.priceInput || tier.priceOutput),
      );
      last = tier.minPromptTokens;
    }
  }
  return m as Identity;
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
  const routes = catalog.filter((m) => m.router).map((m) => m.router);
  check(new Set(routes).size === routes.length);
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
      check(Array.isArray(row) && row.length === 6);
      const [index, rank, score, ci, votes, change] = row;
      check(
        Number.isSafeInteger(index) &&
          catalog[index] &&
          !seen.has(index) &&
          Number.isSafeInteger(rank) &&
          rank > 0 &&
          rank <= b.rows.length &&
          Number.isFinite(score) &&
          typeof ci === "string" &&
          /^-?\d+\.\d–-?\d+\.\d$/.test(ci) &&
          (votes === null || (Number.isSafeInteger(votes) && votes >= 0)) &&
          (change === null ||
            (b.previousDate &&
              !catalog[index].ambiguous &&
              Number.isSafeInteger(change) &&
              rank + change > 0)),
      );
      seen.add(index);
      used.add(index);
      models.push({ ...catalog[index], rank, score, ci, votes, change });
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
