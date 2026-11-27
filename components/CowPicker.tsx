import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Input } from "@/components/Field";
import { font } from "@/constants/theme";
import { useAnimals } from "@/src/hooks/useAnimals";
import { useColors } from "@/src/hooks/useColors";

export type PickedCow = { id: string; kg: string };

/**
 * Cows of one herd to pick for an Antibiotic or Colostrum milking, from the
 * phone's own animals copy (works offline). Optional kg beside each picked cow.
 */
export function CowPicker({
  herd,
  value,
  onChange,
  accent,
}: {
  herd: string;
  value: PickedCow[];
  onChange: (v: PickedCow[]) => void;
  accent: string;
}) {
  const c = useColors();
  const [query, setQuery] = useState("");
  const { data: all = [] } = useAnimals();
  const cows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((a) => a.sex === "F" && a.herd === herd && (a.status ?? "Active") !== "Sold" )
      .filter((a) => !q || `${a.id} ${a.name} ${a.tag ?? ""}`.toLowerCase().includes(q));
  }, [all, herd, query]);
  const picked = new Map(value.map((v) => [v.id, v.kg]));

  const toggle = (id: string) =>
    onChange(picked.has(id) ? value.filter((v) => v.id !== id) : [...value, { id, kg: "" }]);
  const setKg = (id: string, kg: string) => onChange(value.map((v) => (v.id === id ? { ...v, kg } : v)));
  const allShown = cows.length > 0 && cows.every((a) => picked.has(a.id));
  const toggleAll = () =>
    onChange(
      allShown
        ? value.filter((v) => !cows.some((a) => a.id === v.id))
        : [...value, ...cows.filter((a) => !picked.has(a.id)).map((a) => ({ id: a.id, kg: "" }))],
    );

  if (!herd) return <Text style={[s.muted, { color: c.textMuted }]}>Choose the herd first.</Text>;
  return (
    <View>
      <Input value={query} onChangeText={setQuery} placeholder="Search by tag or name" autoCapitalize="none" />
      <View style={s.head}>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>{value.length} picked</Text>
        <Pressable onPress={toggleAll} hitSlop={8}>
          <Text style={[{ color: accent, fontSize: 13 }, font("600")]}>{allShown ? "Clear shown" : "Pick all shown"}</Text>
        </Pressable>
      </View>
      {cows.length === 0 ? <Text style={[s.muted, { color: c.textMuted }]}>No cows found in this herd.</Text> : null}
      {cows.map((a) => {
        const on = picked.has(a.id);
        return (
          <View key={a.id} style={[s.row, { borderColor: c.borderSubtle }]}>
            <Pressable style={s.pick} onPress={() => toggle(a.id)} accessibilityState={{ selected: on }}>
              <View style={[s.cb, { borderColor: on ? accent : c.border }, on && { backgroundColor: accent }]}>
                {on ? <MaterialCommunityIcons name="check" size={13} color="#FFFFFF" /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={1}>{a.name || a.id}</Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>{a.tag || a.id}</Text>
              </View>
            </Pressable>
            {on ? (
              <View style={{ width: 84 }}>
                <Input
                  value={picked.get(a.id) ?? ""}
                  onChangeText={(t) => setKg(a.id, t)}
                  keyboardType="decimal-pad"
                  placeholder="kg"
                />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  pick: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 },
  cb: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  muted: { fontSize: 13, paddingVertical: 10 },
});
