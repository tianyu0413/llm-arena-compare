export type Kind = "text" | "code";
export type Model = {
  id: string;
  name: string;
  organization: string;
  license: string;
  rank: number;
  score: number;
  ci: string;
  votes: number;
  change: number | null;
  priceInput: string | null;
  priceOutput: string | null;
  context: string | null;
  router?: string;
  ambiguous?: boolean;
};
export type Board = {
  date: string;
  previousDate: string | null;
  models: Model[];
  stale: boolean;
  fetchedAt: string;
};
