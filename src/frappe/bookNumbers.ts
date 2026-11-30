import { getClient } from "@/src/services/api";
import { storage } from "@/src/services/storage";
import { remember, suggestOffline, type HighWater } from "./bookNumbersCore";

export { isBookNumber, normaliseBook } from "./bookNumbersCore";

const KEY = "book_high_water";

const load = async (): Promise<HighWater> => {
  try {
    const raw = await storage.getItem(KEY);
    return raw ? (JSON.parse(raw) as HighWater) : {};
  } catch {
    return {};
  }
};

export const saveHighWater = async (hw: HighWater) => {
  try {
    await storage.setItem(KEY, JSON.stringify(hw));
  } catch {
    /* a missing cache only costs an offline suggestion */
  }
};

/** Suggestions from the server when reachable, else from what this phone has
 *  seen (the cache plus `knownNumbers`, e.g. the animals it has synced). */
export const fetchBookSuggestion = async (
  sex: string,
  isoDate: string | undefined,
  count: number,
  knownNumbers: string[] = [],
): Promise<{ ids: string[]; offline: boolean }> => {
  try {
    const client = await getClient();
    const res = await client.post(
      "/api/method/upande_livestock.serverscripts.breeding.suggest_book_number.suggest_book_number",
      { sex, birth_date: isoDate, count },
    );
    const msg = res.data?.message;
    if (msg?.ok && Array.isArray(msg.ids) && msg.ids.length) {
      await saveHighWater(remember(await load(), msg.ids));
      return { ids: msg.ids, offline: false };
    }
  } catch {
    /* offline: fall through */
  }
  const hw = remember(await load(), knownNumbers);
  return { ids: suggestOffline(hw, sex, isoDate, count), offline: true };
};
