import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Banner } from "@/components/Banner";
import { Button } from "@/components/Button";
import { Chip, Chips } from "@/components/Chips";
import { Field, Input } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { MILK_BLUE } from "@/components/ToneChip";
import { font } from "@/constants/theme";
import { CALF_MAX_AGE_DAYS, ageDays, calfShares, sumKg, type CalfMilkMode } from "@/src/feed/calfMilk";
import { getFeedMilkOptions, type FeedMilkCalf } from "@/src/frappe/calfMilk";
import { useFeedCalfMilk } from "@/src/hooks/mutations";
import { useAnimals } from "@/src/hooks/useAnimals";
import { useColors } from "@/src/hooks/useColors";
import { useHerdFacts } from "@/src/hooks/useHerds";
import { useOperator } from "@/src/hooks/useOperator";
import { extractFrappeError, todayISO } from "@/src/services/api";

const MODES: { key: CalfMilkMode; label: string }[] = [
  { key: "each", label: "Each calf gets (kg)" },
  { key: "total", label: "Total shared" },
  { key: "weight", label: "By body weight" },
];

/** Feed colostrum to calves. The phone records who got how much; the server books the stock. */
export default function FeedMilk({ bar }: { bar: React.ReactNode }) {
  const c = useColors();
  const online = useQuery({
    queryKey: ["feedMilkOptions"],
    queryFn: getFeedMilkOptions,
    staleTime: 30_000,
    retry: false,
  });
  const { data: local = [] } = useAnimals();
  const facts = useHerdFacts();
  const feed = useFeedCalfMilk();
  const { operator } = useOperator();

  const [herd, setHerd] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [mode, setMode] = useState<CalfMilkMode>("each");
  const [qty, setQty] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const colostrum = online.data?.kinds.find((k) => k.key === "Colostrum");

  const calves = useMemo<FeedMilkCalf[]>(() => {
    if (online.data) return online.data.calves;
    return local
      .filter((a) => {
        const d = ageDays(a.dob);
        return (d != null && d < CALF_MAX_AGE_DAYS) || facts.calf.includes(a.herd);
      })
      .map((a) => ({
        id: a.id,
        label: a.tag || a.id,
        name: a.name,
        herd: a.herd,
        herd_label: a.herd,
        sex: a.sex,
        age_days: ageDays(a.dob),
        weight_kg: a.lastWt || null,
        suggested_kg: {},
      }));
  }, [online.data, local, facts.calf]);

  const herds = useMemo(() => {
    if (online.data?.herds.length) return online.data.herds;
    return [...new Set(calves.map((x) => x.herd))].sort().map((h) => ({ name: h, label: h }));
  }, [online.data, calves]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return calves.filter(
      (x) => (!herd || x.herd === herd) && (!q || `${x.id} ${x.label} ${x.name}`.toLowerCase().includes(q)),
    );
  }, [calves, herd, query]);

  const suggested = useMemo(() => {
    const m: Record<string, number | undefined> = {};
    calves.forEach((x) => (m[x.id] = x.suggested_kg?.Colostrum));
    return m;
  }, [calves]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const allShown = shown.length > 0 && shown.every((x) => picked.includes(x.id));
  const pickAll = () =>
    setPicked((p) => (allShown ? p.filter((id) => !shown.some((x) => x.id === id)) : [...new Set([...p, ...shown.map((x) => x.id)])]));

  const shares = calfShares(mode, picked, Number(qty) || 0, suggested);
  const total = shares ? sumKg(shares) : 0;
  const short = colostrum && total > colostrum.stock_kg;
  const canSubmit = !!shares && !feed.isPending;

  const submit = async () => {
    if (!shares) return;
    setError(null);
    const perAnimal: Record<string, number> = {};
    picked.forEach((id, i) => (perAnimal[id] = shares[i]));
    try {
      await feed.mutateAsync({ animals: picked, perAnimal, postingDate: todayISO(), employee: operator ?? undefined });
      setNotice(`Colostrum for ${picked.length} ${picked.length === 1 ? "calf" : "calves"} (${total} kg) saved on this phone. The store is booked when it reaches the server.`);
      setPicked([]);
      setQty("");
    } catch (e) {
      setError(extractFrappeError(e));
    }
  };

  return (
    <Screen title="Feeding" subtitle="Feed milk to calves" back onRefresh={() => online.refetch()} refreshing={online.isRefetching}>
      {bar}
      {notice ? <Banner tone="success">{notice}</Banner> : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <View style={[s.stock, { borderColor: MILK_BLUE, backgroundColor: `${MILK_BLUE}14` }]}>
        <Text style={{ color: MILK_BLUE, fontSize: 13, ...font("600") }}>
          Colostrum in stock: {colostrum ? `${colostrum.stock_kg} ${colostrum.uom || "kg"}` : "unknown offline"}
        </Text>
        {colostrum && !colostrum.ready ? (
          <Text style={{ color: c.textMuted, fontSize: 12 }}>The colostrum store is not set up yet.</Text>
        ) : null}
      </View>

      <Field label="Herd">
        <Chips>
          <Chip label="All" active={!herd} onPress={() => setHerd("")} />
          {herds.map((h) => (
            <Chip key={h.name} label={h.label} active={herd === h.name} onPress={() => setHerd(h.name)} />
          ))}
        </Chips>
      </Field>

      <Field label="Calves">
        <Input value={query} onChangeText={setQuery} placeholder="Search by tag or name" autoCapitalize="none" />
        <View style={s.head}>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>{picked.length} picked</Text>
          <Pressable onPress={pickAll} hitSlop={8}>
            <Text style={{ color: MILK_BLUE, fontSize: 13, ...font("600") }}>{allShown ? "Clear shown" : "Pick all shown"}</Text>
          </Pressable>
        </View>
        {shown.length === 0 ? <Text style={{ color: c.textMuted, fontSize: 13, paddingVertical: 10 }}>No calves found.</Text> : null}
        {shown.map((x) => {
          const on = picked.includes(x.id);
          return (
            <Pressable key={x.id} onPress={() => toggle(x.id)} style={[s.row, { borderColor: c.borderSubtle }]} accessibilityState={{ selected: on }}>
              <View style={[s.cb, { borderColor: on ? MILK_BLUE : c.border }, on && { backgroundColor: MILK_BLUE }]}>
                {on ? <MaterialCommunityIcons name="check" size={13} color="#FFFFFF" /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={1}>{x.label}{x.name && x.name !== x.label ? ` · ${x.name}` : ""}</Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>
                  {x.herd_label}{x.age_days != null ? ` · ${x.age_days} d` : ""}{x.weight_kg ? ` · ${x.weight_kg} kg` : ""}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </Field>

      <Field label="How much">
        <Chips>
          {MODES.map((m) => (
            <Chip key={m.key} label={m.label} active={mode === m.key} onPress={() => setMode(m.key)} />
          ))}
        </Chips>
        {mode === "weight" ? (
          <Text style={{ color: c.textMuted, fontSize: 12, paddingVertical: 6 }}>
            {online.data ? "Uses each calf's suggested kg; every picked calf must be weighed." : "Needs a connection for the suggested kg."}
          </Text>
        ) : (
          <Input
            value={qty}
            onChangeText={setQty}
            keyboardType="decimal-pad"
            placeholder={mode === "each" ? "kg for each calf" : "kg for all calves together"}
          />
        )}
      </Field>

      {picked.length > 0 ? (
        shares ? (
          <Banner tone={short ? "warning" : "info"}>
            {picked.length} {picked.length === 1 ? "calf" : "calves"}, {total} kg in all
            {mode === "total" ? `, about ${shares[0]} kg each` : ""}
            {short ? `. This is more than the ${colostrum?.stock_kg} kg in stock.` : "."}
          </Banner>
        ) : mode === "weight" ? (
          <Banner tone="warning">Every picked calf needs a suggested kg (weigh the calf) for this mode.</Banner>
        ) : null
      ) : null}

      <Button label={feed.isPending ? "Saving…" : "Feed colostrum"} onPress={submit} disabled={!canSubmit} loading={feed.isPending} />
    </Screen>
  );
}

const s = StyleSheet.create({
  stock: { borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 8 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  cb: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
