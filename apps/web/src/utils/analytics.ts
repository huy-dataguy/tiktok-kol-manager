export const DEFAULT_CPM = 200_000; // VND per 1,000 views

export function estimateCastPrice(
  medianViews: number | null,
  rateQuote?: number | null,
  cpm: number = DEFAULT_CPM,
): number | null {
  if (rateQuote !== undefined && rateQuote !== null && rateQuote > 0) return rateQuote;
  if (!medianViews || medianViews <= 0) return null;
  return Math.round((medianViews / 1000) * cpm);
}

export function viewsPerMillion(
  medianViews: number | null,
  price: number | null,
): number | null {
  if (!medianViews || !price || price <= 0) return null;
  return Math.round(medianViews / (price / 1_000_000));
}

export function costPerThousandViews(
  medianViews: number | null,
  price: number | null,
): number | null {
  if (!medianViews || medianViews <= 0 || !price || price <= 0) return null;
  return Math.round(price / (medianViews / 1000));
}

export function percentile(values: number[], p: number): number | null {
  const clean = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const index = Math.min(clean.length - 1, Math.max(0, Math.round((p / 100) * (clean.length - 1))));
  return clean[index];
}

export function budgetScenario(input: {
  totalBudget: number;
  pricePerPost: number | null;
  medianViews: number | null;
  er: number | null;
}) {
  const { totalBudget, pricePerPost, medianViews, er } = input;
  const posts = pricePerPost && pricePerPost > 0 ? Math.floor(totalBudget / pricePerPost) : 0;
  const reach = posts * (medianViews ?? 0);
  const engagements = reach * (er ?? 0);
  return {
    posts,
    reach,
    engagements,
    costPerThousandViews: costPerThousandViews(medianViews, pricePerPost),
  };
}
