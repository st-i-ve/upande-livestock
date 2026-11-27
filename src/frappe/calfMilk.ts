import { OpsError } from "@/src/frappe/opsError";
import { getClient } from "@/src/services/api";

export type CalfMilkInput = {
  /** The id the offline queue gave this feeding; the server files it once per id. */
  clientRef?: string;
  animals: string[];
  /** kg per calf id, already worked out on the phone. */
  perAnimal: Record<string, number>;
  postingDate?: string;
  employee?: string;
};

/** Feed colostrum to calves. The server books the stock and the feeding events. */
export const recordCalfMilk = async (input: CalfMilkInput): Promise<any> => {
  const body: Record<string, any> = {
    kind: "Colostrum",
    animals: input.animals,
    per_animal: input.perAnimal,
  };
  if (input.clientRef) body.client_ref = input.clientRef;
  if (input.postingDate) body.posting_date = input.postingDate;
  if (input.employee) body.employee = input.employee;
  const client = await getClient();
  const res = await client.post(
    "/api/method/upande_livestock.serverscripts.mobile.record_calf_milk.record_calf_milk",
    body,
  );
  const msg = res.data?.message;
  if (!msg) throw new Error("Feeding milk returned nothing.");
  if (msg.error) throw new OpsError(msg.error, msg.code);
  return msg;
};

export type FeedMilkCalf = {
  id: string;
  label: string;
  name: string;
  herd: string;
  herd_label: string;
  sex: string;
  age_days: number | null;
  weight_kg: number | null;
  suggested_kg: { Colostrum?: number };
};

export type FeedMilkOptions = {
  kinds: { key: string; item: string; warehouse: string; stock_kg: number; ready: boolean; uom: string }[];
  calves: FeedMilkCalf[];
  herds: { name: string; label: string }[];
};

export const getFeedMilkOptions = async (): Promise<FeedMilkOptions> => {
  const client = await getClient();
  const res = await client.post(
    "/api/method/upande_livestock.serverscripts.feeding.feed_milk_options.feed_milk_options",
    {},
  );
  const msg = res.data?.message;
  if (!msg || msg.error) throw new OpsError(msg?.error || "Could not read the milk store.", msg?.code);
  return { kinds: [], calves: [], herds: [], ...msg };
};
