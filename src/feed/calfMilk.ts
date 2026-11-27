/** How colostrum is shared out among the calves picked on the Feed milk tab. */
export type CalfMilkMode = "each" | "total" | "weight";

export const CALF_MAX_AGE_DAYS = 120;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The kg each picked calf will get, in the order of `ids`; null when it cannot
 * be worked out yet (nothing typed, no calves, or a calf without a weight in
 * "weight" mode). `total` splits equally to 3 decimals, the last calf taking
 * the rounding so the shares add up to the total.
 */
export const calfShares = (
  mode: CalfMilkMode,
  ids: readonly string[],
  value: number,
  suggested: Readonly<Record<string, number | null | undefined>> = {},
): number[] | null => {
  if (!ids.length) return null;
  if (mode === "weight") {
    const out = ids.map((id) => suggested[id]);
    return out.every((x) => typeof x === "number" && x > 0) ? (out as number[]) : null;
  }
  if (!(value > 0)) return null;
  if (mode === "each") return ids.map(() => value);
  const share = round3(value / ids.length);
  const shares = ids.map(() => share);
  shares[shares.length - 1] = round3(value - share * (ids.length - 1));
  return shares;
};

export const sumKg = (xs: readonly number[]) => round3(xs.reduce((a, b) => a + b, 0));

/** Whole days between an ISO birth date and today; null when the date is unusable. */
export const ageDays = (dob: string | null | undefined, today: Date = new Date()): number | null => {
  if (!dob) return null;
  const t = Date.parse(dob.slice(0, 10));
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - t) / 86_400_000);
};
