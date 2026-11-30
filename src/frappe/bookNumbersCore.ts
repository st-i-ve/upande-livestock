/**
 * The farm's book number: A for a heifer, B for a bull, a 3-digit sequence, a
 * slash and the 2-digit birth year (A063/26). The server is the authority and
 * re-checks every number when a calving syncs; this only SUGGESTS, and keeps
 * the highest sequence it has seen per letter and year so a suggestion can be
 * made with no signal. A number taken meanwhile is refused by the server and
 * lands in "Needs attention" - it is never silently renumbered.
 */

export type HighWater = Record<string, number>; // "A/26" -> highest sequence seen

const SHAPE = /^([AB])(\d{3})\/(\d{2})$/;

const keyOf = (prefix: string, yy: number) => `${prefix}/${String(yy).padStart(2, "0")}`;

export const prefixFor = (sex: string): "A" | "B" => (sex === "Male" ? "B" : "A");

const yearOf = (isoDate?: string): number => {
  const y = isoDate ? Number(isoDate.slice(0, 4)) : new Date().getFullYear();
  return (Number.isFinite(y) ? y : new Date().getFullYear()) % 100;
};

/** Upper-case, a letter O read as 0, a short sequence zero-padded. Anything that
 *  is not a book number comes back upper-cased and otherwise untouched. */
export const normaliseBook = (raw: string): string => {
  const t = (raw || "").trim().toUpperCase().replace(/\\/g, "/");
  const m = /^([A-Z])\s*([O0-9]{1,3})\s*\/\s*(\d{2})$/.exec(t);
  if (!m) return t;
  return `${m[1]}${m[2].replace(/O/g, "0").padStart(3, "0")}/${m[3]}`;
};

export const isBookNumber = (raw: string): boolean => SHAPE.test(normaliseBook(raw));

/** Fold numbers (animal names, suggestions) into the remembered high-water marks. */
export const remember = (hw: HighWater, numbers: string[]): HighWater => {
  const out = { ...hw };
  for (const n of numbers) {
    const m = SHAPE.exec(normaliseBook(n));
    if (!m) continue;
    const k = keyOf(m[1], Number(m[3]));
    out[k] = Math.max(out[k] ?? 0, Number(m[2]));
  }
  return out;
};

/** `count` consecutive numbers after the highest known, with no signal. */
export const suggestOffline = (hw: HighWater, sex: string, isoDate: string | undefined, count: number): string[] => {
  const prefix = prefixFor(sex);
  const yy = yearOf(isoDate);
  const start = (hw[keyOf(prefix, yy)] ?? 0) + 1;
  const out: string[] = [];
  for (let i = 0; i < Math.max(1, count) && start + i <= 999; i++) {
    out.push(`${prefix}${String(start + i).padStart(3, "0")}/${String(yy).padStart(2, "0")}`);
  }
  return out;
};

/** Numbers handed to calves already on this form must not be suggested twice. */
export const skipUsed = (ids: string[], used: string[]): string[] => {
  const taken = new Set(used.map(normaliseBook));
  return ids.filter((i) => !taken.has(i));
};

