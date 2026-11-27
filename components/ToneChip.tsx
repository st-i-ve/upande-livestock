import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { font } from "@/constants/theme";
import { useColors } from "@/src/hooks/useColors";

/** Blue used for the milk-stock accents (the theme's `info` is black). */
export const MILK_BLUE = "#2563EB";

/** A chip that keeps a colour of its own: filled-tint and bold when active. */
export function ToneChip({
  label,
  active,
  color,
  onPress,
}: {
  label: string;
  active?: boolean;
  color: string;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={[
        s.chip,
        { backgroundColor: active ? `${color}22` : c.bgMuted, borderColor: active ? color : color + "66" },
      ]}
    >
      <Text style={[s.text, { color: active ? color : c.textMuted }, active && font("600")]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  text: { fontSize: 13 },
});
