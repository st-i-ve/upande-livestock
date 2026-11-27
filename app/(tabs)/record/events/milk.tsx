
import React, { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { CowPicker, type PickedCow } from "@/components/CowPicker";
import { Chips } from "@/components/Chips";
import { MILK_BLUE, ToneChip } from "@/components/ToneChip";
import type { MilkPurpose } from "@/src/frappe/milkRecording";
import { Banner } from "@/components/Banner";
import { Button } from "@/components/Button";
import { toHHMM, toISODate } from "@/components/DateTimeField";
import { TimeCounter } from "@/components/TimeCounter";
import { Field, Input, Textarea } from "@/components/Field";
import { Picker } from "@/components/Picker";
import { Screen } from "@/components/Screen";
import { useColors } from "@/src/hooks/useColors";
import { useCreateMilkRecording } from "@/src/hooks/mutations";
import { useOffline } from "@/components/OnlineOnlyNotice";
import { useEligibility } from "@/src/hooks/useEligibility";
import { useHerds } from "@/src/hooks/useHerds";
import { useFinishRecording } from "@/src/hooks/useRecordContext";
import { useRecordDraft } from "@/src/hooks/useRecordDraft";
import { extractFrappeError } from "@/src/services/api";
import { usePullToRefresh, useRefreshOnFocus } from "@/src/hooks/useServerLists";

export default function Milk() {
  const finish = useFinishRecording();
  const c = useColors();
  const s = useMemo(() => makeStyles(c), [c]);

  const { data: herds = [] } = useHerds();
  const { data: eligibility } = useEligibility();
  const mutation = useCreateMilkRecording();
  const offline = useOffline();
  const { refreshing, onRefresh } = usePullToRefresh();
  useRefreshOnFocus();

  // Only herds that actually produce milk. The backend derives this list from
  // Herd Movement settings; the `custom_is_milking` flag is the fallback until
  // it loads, so a slow response never offers a dry herd.
  const milkingHerds = useMemo(() => {
    const fromServer = eligibility?.milking_herds ?? [];
    const names = fromServer.length
      ? fromServer
      : herds.filter((h) => h.isMilking).map((h) => h.n);
    return names.slice().sort();
  }, [eligibility, herds]);

  const [herd, setHerd] = useState("");
  // The date is not asked for: milk is recorded at the parlour, for the
  // milking that just happened.
  const [date] = useState(() => toISODate(new Date()));
  const [time, setTime] = useState(() => toHHMM(new Date()));
  const [totalKg, setTotalKg] = useState("");
  const [remarks, setRemarks] = useState("");
  const [purpose, setPurpose] = useState<MilkPurpose>("Normal");
  const [cows, setCows] = useState<PickedCow[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Left by a tab switch with input in it: kept for "Continue recording".
  useRecordDraft({
    title: "Milk recording",
    state: { herd, time, totalKg, remarks, purpose, cows },
    filled: purpose !== "Normal" || !!herd || !!totalKg.trim() || !!remarks.trim(),
    restore: (x) => {
      setHerd(x.herd);
      setTime(x.time);
      setTotalKg(x.totalKg);
      setRemarks(x.remarks);
      setPurpose(x.purpose ?? "Normal");
      setCows(x.cows ?? []);
    },
  });

  const special = purpose !== "Normal";
  const accent = purpose === "Antibiotic" ? c.danger : MILK_BLUE;
  const cowKg = cows.reduce((a, x) => a + (Number(x.kg) || 0), 0);
  const allCowsHaveKg = cows.length > 0 && cows.every((x) => Number(x.kg) > 0);
  // Cows with their own kg add up to the total; otherwise the typed total stands.
  const kg = Number(totalKg) || (allCowsHaveKg ? Math.round(cowKg * 1000) / 1000 : 0);
  const canSubmit = !!herd && kg > 0 && (!special || cows.length > 0) && !mutation.isPending;
  const changeHerd = (next: string) => {
    setHerd(next);
    setCows([]);
  };

  const submit = async () => {
    if (!canSubmit) return;
    setError(null);
    // Submit the Herds doc's `herd_name` as the Link value — that is what the
    // field points at, even though this schema names the doc the same thing.
    const herdDoc = herds.find((h) => h.n === herd);
    try {
      const r = await mutation.mutateAsync({
        herd,
        recordingDate: date,
        milkingTime: time,
        totalYieldKg: kg,
        milkPurpose: purpose,
        animals: special
          ? cows.map((x) => ({ animal: x.id, yieldKg: Number(x.kg) > 0 ? Number(x.kg) : undefined }))
          : undefined,
        cowsMilked: special ? cows.length : herdDoc?.cnt || undefined,
        // No pricePerKg: the Milk Recording server script pulls it from
        // Livestock Settings (custom_milk_price_per_kg). Sending a copy from
        // the handset would override the real figure with whatever was
        // hardcoded when the build shipped — and price feeds milk_revenue,
        // which posts a Journal Entry.
        remarks: remarks.trim() || undefined,
      });
      if (offline && r.queued) {
        Alert.alert(
          "Saved on this phone",
          "No connection. The milking is kept here and sent when you are back online. The server checks its date then.",
        );
      }
      finish("Milk recording");
    } catch (err) {
      setError(extractFrappeError(err));
    }
  };

  return (
    <Screen title="Milk recording" subtitle="Record a herd's yield" back onRefresh={onRefresh} refreshing={refreshing}>
      {offline ? (
        <Banner tone="info" icon="wifi-off">
          No connection. Milking works offline: it is kept on this phone and sent when you are back online.
        </Banner>
      ) : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}

      <Chips>
        <ToneChip label="Normal milking" active={purpose === "Normal"} color={c.text} onPress={() => setPurpose("Normal")} />
        <ToneChip label="Antibiotic milk" active={purpose === "Antibiotic"} color={c.danger} onPress={() => setPurpose("Antibiotic")} />
        <ToneChip label="Colostrum" active={purpose === "Colostrum"} color={MILK_BLUE} onPress={() => setPurpose("Colostrum")} />
      </Chips>
      {purpose === "Antibiotic" ? (
        <Banner tone="danger">
          Antibiotic milk is stocked tagged and never sold. The whole milking is withheld. Pick the cows it came from.
        </Banner>
      ) : null}
      {purpose === "Colostrum" ? (
        <View style={[s.colostrum, { borderColor: MILK_BLUE, backgroundColor: `${MILK_BLUE}14` }]}>
          <Text style={{ color: MILK_BLUE, fontSize: 13 }}>
            Colostrum is stocked in the colostrum store for calves and never sold. Pick the cows it came from.
          </Text>
        </View>
      ) : null}

      <Field label="Herd">
        {milkingHerds.length ? (
          <Picker
            value={herd || "Select a milking herd"}
            onChange={changeHerd}
            options={milkingHerds}
          />
        ) : (
          <Text style={s.empty}>No milking herds found.</Text>
        )}
      </Field>

      <Field label="Time of milking">
        <TimeCounter value={time} onChange={setTime} />
      </Field>

      {special ? (
        <Field label="Cows" help="Optional kg for each cow; if every cow has kg the total is worked out.">
          <CowPicker herd={herd} value={cows} onChange={setCows} accent={accent} />
        </Field>
      ) : null}

      <Field label="Total yield (kg)" help={special && allCowsHaveKg && !Number(totalKg) ? `From the cows: ${kg} kg` : undefined}>
        <Input
          value={totalKg}
          onChangeText={setTotalKg}
          keyboardType="decimal-pad"
          placeholder="0"
          returnKeyType="done"
        />
      </Field>

      <Field label="Remarks" help="Optional.">
        <Textarea
          value={remarks}
          onChangeText={setRemarks}
          placeholder="Anything worth noting about this milking"
        />
      </Field>

      <Button
        label={mutation.isPending ? "Submitting…" : "Submit"}
        onPress={submit}
        disabled={!canSubmit}
        loading={mutation.isPending}
      />
    </Screen>
  );
}

const makeStyles = (c: ReturnType<typeof useColors>) =>
  StyleSheet.create({
    colostrum: { borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 8 },
    empty: { fontSize: 13, color: c.textMuted, paddingVertical: 10 },
  });
