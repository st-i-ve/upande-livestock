import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert } from "react-native";

import { AnimalPickerButton } from "@/components/AnimalPickerButton";
import { BackdateBanner } from "@/components/BackdateBanner";
import { BackdateButton } from "@/components/BackdateButton";
import { Banner } from "@/components/Banner";
import { OfflineNotice } from "@/components/OnlineOnlyNotice";
import { Button } from "@/components/Button";
import { Chip, Chips } from "@/components/Chips";
import { DateField, fromISODate } from "@/components/DateTimeField";
import { Field, FieldRow, Input } from "@/components/Field";
import { Picker } from "@/components/Picker";
import { Screen } from "@/components/Screen";
import { SectionTitle } from "@/components/SectionTitle";
import { CalfPhotoField } from "@/components/CalfPhotoField";
import { fetchBookSuggestion, isBookNumber, normaliseBook } from "@/src/frappe/bookNumbers";
import type { CalfInput } from "@/src/frappe/calves";
import type { FileAsset } from "@/src/frappe/files";
import { useAnimals } from "@/src/hooks/useAnimals";
import { useBackdate } from "@/src/hooks/useBackdate";
import { useBackdatingWindow } from "@/src/hooks/useBackdatingWindow";
import { useOperator } from "@/src/hooks/useOperator";
import { useCreateAnimalEvent } from "@/src/hooks/mutations";
import { useHerds } from "@/src/hooks/useHerds";
import { useLivestockSettings } from "@/src/hooks/useLivestockSettings";
import { extractFrappeError } from "@/src/services/api";
import type { Animal } from "@/types";
import { useRecordDraft } from "@/src/hooks/useRecordDraft";
import { calvingOutcomes, type CalvingOutcome } from "@/src/events/disabled";
import { useDisabledEvents } from "@/src/hooks/useDisabledEvents";

type CalfRow = {
  key: number;
  sex: "Female" | "Male";
  /** Suggested until the person types over it. */
  bookNumber: string;
  bookTouched: boolean;
  burnName: string;
  birthWt: string;
  coat: string;
  health: "Healthy" | "Weak" | "Needs Attention" | "Critical";
  /** "" = the herd Settings routes this sex to. */
  herdPick: string;
  isStillborn: boolean;
  photo: FileAsset | null;
};

let nextCalfKey = 1;
const blankCalf = (): CalfRow => ({
  key: nextCalfKey++,
  sex: "Female",
  bookNumber: "",
  bookTouched: false,
  burnName: "",
  birthWt: "",
  coat: "",
  health: "Healthy",
  herdPick: "",
  isStillborn: false,
  photo: null,
});

export default function Calving() {
  const { data: animals = [] } = useAnimals();
  const { data: herds = [] } = useHerds();
  const { data: settings } = useLivestockSettings();

  const { operator, missingMessage } = useOperator();
  const { isBackdating, eventDate: backdateDate, setEventDate: setBackdateDate } = useBackdate();
  const { today: serverToday } = useBackdatingWindow();
  const [dam, setDam] = useState<Animal | null>(null);
  const [picked, setOutcome] = useState<CalvingOutcome>("Live Birth");
  // Abortion is its own event type: offered only while the farm has it switched on.
  const outcomes = calvingOutcomes(useDisabledEvents());
  const outcome: CalvingOutcome = outcomes.includes(picked) ? picked : "Live Birth";
  const [abortionCause, setAbortionCause] = useState<
    "Infectious" | "Nutritional" | "Traumatic" | "Congenital" | "Unknown" | "Other"
  >("Unknown");
  const [coatNote, setCoatNote] = useState("");
  const [calves, setCalves] = useState<CalfRow[]>(() => [blankCalf()]);
  const [toHerdPick, setToHerd] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const pregnantCount = animals.filter((a) => a.pregnant).length;

  // Default dam destination: Livestock Settings → high_yield_herd if set,
  // otherwise the first milking herd, otherwise the first available herd.
  const fromSettings = settings?.high_yield_herd;
  const defaultToHerd =
    fromSettings && herds.some((h) => h.n === fromSettings)
      ? fromSettings
      : (herds.find((h) => h.isMilking)?.n ?? herds[0]?.n ?? "");
  const toHerd = toHerdPick || defaultToHerd;

  // Default calf herd, per calf: Female -> female_calf_herd, Male -> male_calf_herd.
  const defaultCalfHerd = (sex: "Female" | "Male") => {
    const t = sex === "Female" ? settings?.female_calf_herd : settings?.male_calf_herd;
    return t && herds.some((h) => h.n === t) ? t : (herds[0]?.n ?? "");
  };
  // Fill each calf's number the person has not typed over: one request per sex
  // so twins are consecutive. Offline, the phone falls back to what it has seen.
  const suggestKey =
    (isBackdating ? backdateDate : serverToday) +
    "|" + calves.map((c) => `${c.key}:${c.sex}:${c.isStillborn ? 1 : 0}:${c.bookTouched ? 1 : 0}`).join("|");
  const [offlineSuggestion, setOfflineSuggestion] = useState(false);
  useEffect(() => {
    if (outcome !== "Live Birth") return;
    let live = true;
    void (async () => {
      for (const sex of ["Female", "Male"] as const) {
        const group = calves.filter((c) => c.sex === sex && !c.isStillborn);
        if (!group.length) continue;
        const r = await fetchBookSuggestion(
          sex,
          isBackdating ? backdateDate : serverToday,
          group.length,
          animals.map((a) => a.id),
        );
        if (!live) return;
        setOfflineSuggestion(r.offline);
        setCalves((s) => {
          let k = 0;
          return s.map((c) =>
            c.sex !== sex || c.isStillborn || c.bookTouched ? c : { ...c, bookNumber: r.ids[k++] ?? c.bookNumber },
          );
        });
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestKey, outcome]);

  const patchCalf = (key: number, patch: Partial<CalfRow>) =>
    setCalves((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  const mutation = useCreateAnimalEvent();

  // Left by a tab switch with input in it: kept for "Continue recording".
  const calvingFilled =
    !!dam || outcome !== "Live Birth" || !!coatNote.trim() || calves.length > 1 ||
    calves.some((c) => !!(c.burnName.trim() || c.birthWt.trim() || c.coat.trim() || c.photo));
  const { clear: clearDraft } = useRecordDraft({
    title: outcome === "Abortion" ? "Abortion" : "Calving",
    state: { dam, outcome, abortionCause, coatNote, calves, toHerdPick, day: isBackdating ? backdateDate : "" },
    filled: calvingFilled,
    restore: (d) => {
      if (isBackdating && d.day) setBackdateDate(d.day);
      setDam(d.dam);
      setOutcome(d.outcome);
      setAbortionCause(d.abortionCause);
      setCoatNote(d.coatNote);
      setCalves(d.calves);
      setToHerd(d.toHerdPick);
    },
  });

  const handleSubmit = async () => {
    setError(null);
    if (!operator) return setError(missingMessage);
    if (!dam) return setError("Pick the dam (mother).");
    if (outcome === "Live Birth" && calves.some((c) => !c.isStillborn && !c.burnName.trim())) {
      return setError("Give every live calf a name.");
    }

    // A pregnancy loss is not a calving with a bad outcome. It closes the
    // pregnancy and re-opens the cow for service, and the server refuses
    // "Abortion" on a Calving event outright.
    if (outcome === "Abortion") {
      try {
        await mutation.mutateAsync({
          eventType: "Abortion",
          animal: dam.id,
          currentHerd: dam.herd,
          operator,
          eventDate: isBackdating ? backdateDate : serverToday,
          abortionCause,
          abortionNotes: coatNote || undefined,
        });
        Alert.alert(
          "Abortion saved",
          `${dam.name}'s pregnancy is closed. She becomes servable again once the waiting period is up.`,
        );
        clearDraft();
        router.replace("/(tabs)/record/success?name=Abortion");
      } catch (err) {
        setError(extractFrappeError(err));
      }
      return;
    }

    try {
      const r = await mutation.mutateAsync({
        eventType: "Calving",
        animal: dam.id,
        currentHerd: dam.herd,
        operator,
        eventDate: isBackdating ? backdateDate : serverToday,
        calvingOutcome: outcome as "Live Birth" | "Still Birth",
        toHerd: toHerd || undefined,
        calves:
          outcome === "Live Birth"
            ? calves.map(
                (c): CalfInput => ({
                  sex: c.sex,
                  bookNumber: c.isStillborn ? undefined : normaliseBook(c.bookNumber) || undefined,
                  burnName: c.burnName.trim(),
                  birthWeightKg: c.birthWt ? Number(c.birthWt) : undefined,
                  coatColour: c.coat || undefined,
                  healthStatus: c.health,
                  herd: c.herdPick || defaultCalfHerd(c.sex) || undefined,
                  isStillborn: c.isStillborn,
                  photo: c.photo,
                }),
              )
            : [{ sex: calves[0]?.sex ?? "Female", isStillborn: true }],
      });

      // Saved on the phone; the server numbers the calves (A heifers, B bulls) when it
      // gets the calving, and they reach this phone with the next animals sync.
      void r;
      const nCalves = outcome === "Live Birth" ? calves.length : 0;
      Alert.alert(
        "Calving saved",
        nCalves
          ? `${dam.name} calved ${nCalves === 1 ? "one calf" : `${nCalves} calves`}. Kept on this phone and sent when there is signal; the server checks the book numbers then.`
          : `${dam.name} marked as calved (${outcome}). Kept on this phone and sent when there is signal.`,
      );
      clearDraft();
      router.replace("/(tabs)/record/success?name=Calving");
    } catch (err) {
      setError(extractFrappeError(err));
    }
  };

  return (
    <Screen
      title="Calving"
      subtitle="Birth event from existing pregnancy"
      back
      headerRight={isBackdating ? undefined : <BackdateButton type="calving" />}
    >
      {isBackdating ? <BackdateBanner /> : null}
      {pregnantCount === 0 ? (
        <Banner tone="warning">No pregnant cows on record.</Banner>
      ) : null}


      <Field label="Dam (mother)" help="If your cow isn't here, she has no pregnancy on record. Use the + button to add a Pregnancy Diagnosis first.">
        <AnimalPickerButton
          title="Select dam (pregnant only)"
          placeholder="Search pregnant cow..."
          include={(a) => a.pregnant === 1}
          emptyAction={{ label: "Add pregnancy", onPress: () => router.push("/(tabs)/record/events/pd") }}
          value={dam}
          onPickSingle={setDam}
        />
      </Field>

      <FieldRow>
        <Field label="Calving date" style={{ flex: 1 }}>
          {isBackdating ? (
            <DateField value={backdateDate} onChange={setBackdateDate} maximumDate={fromISODate(serverToday)} />
          ) : (
            <Input value={serverToday} editable={false} />
          )}
        </Field>
        <Field label="Outcome" style={{ flex: 1 }}>
          <Picker
            value={outcome}
            onChange={(v) => setOutcome(v as typeof outcome)}
            options={outcomes}
          />
        </Field>
      </FieldRow>

      <Field
        label="Dam moves to herd"
        help={settings?.high_yield_herd ? "Default from Livestock Settings → Lactating herd." : "Pick the milking group the dam will join."}
      >
        <Picker value={toHerd} onChange={setToHerd} options={herds.map((h) => h.n)} />
      </Field>

      {outcome === "Abortion" ? (
        <>
          <SectionTitle>Pregnancy loss</SectionTitle>
          <Field
            label="Cause"
            help="Recorded so a pattern across the herd can be seen. Pick Unknown rather than guessing."
          >
            <Picker
              value={abortionCause}
              onChange={(v) => setAbortionCause(v as typeof abortionCause)}
              options={["Infectious", "Nutritional", "Traumatic", "Congenital", "Unknown", "Other"]}
            />
          </Field>
          <Field label="Notes">
            <Input
              value={coatNote}
              onChangeText={setCoatNote}
              placeholder="What was observed"
            />
          </Field>
        </>
      ) : null}

      {outcome === "Live Birth" ? (
        <>
          {calves.map((c, i) => (
            <React.Fragment key={c.key}>
              <SectionTitle>{calves.length > 1 ? `Calf ${i + 1} of ${calves.length}` : "Calf details"}</SectionTitle>
              <Field label="Sex">
                <Chips>
                  <Chip label="Female" active={c.sex === "Female"} onPress={() => patchCalf(c.key, { sex: "Female", herdPick: "", bookTouched: false })} />
                  <Chip label="Male" active={c.sex === "Male"} onPress={() => patchCalf(c.key, { sex: "Male", herdPick: "", bookTouched: false })} />
                  <Chip label="Stillborn" active={c.isStillborn} onPress={() => patchCalf(c.key, { isStillborn: !c.isStillborn })} />
                </Chips>
              </Field>
              {c.isStillborn ? null : (
                <Field
                  label="Calf book number"
                  help={
                    c.bookNumber && !isBookNumber(c.bookNumber)
                      ? "Not a book number - it looks like A063/26 (A heifer, B bull, 3 digits, /, birth year)."
                      : offlineSuggestion
                        ? "Suggested from this phone's last sync. If someone used it meanwhile, the calving will wait under Needs attention for you to change it."
                        : c.sex === "Female"
                          ? "A series (heifer), suggested. Change it if the paper says otherwise."
                          : "B series (bull), suggested. Change it if the paper says otherwise."
                  }
                >
                  <Input
                    value={c.bookNumber}
                    onChangeText={(v) => patchCalf(c.key, { bookNumber: v.toUpperCase(), bookTouched: true })}
                    autoCapitalize="characters"
                    placeholder="A063/26"
                  />
                </Field>
              )}
              {c.isStillborn ? null : (
                <>
                  <Field
                    label="Calf moves to herd"
                    help={c.sex === "Female" ? "Default: heifer herd from Livestock Settings." : "Default: bull herd from Livestock Settings."}
                  >
                    <Picker
                      value={c.herdPick || defaultCalfHerd(c.sex)}
                      onChange={(v) => patchCalf(c.key, { herdPick: v })}
                      options={herds.map((h) => h.n)}
                    />
                  </Field>
                  <Field label="Calf name">
                    <Input value={c.burnName} onChangeText={(v) => patchCalf(c.key, { burnName: v })} placeholder="e.g. BLOSSOM" autoCapitalize="characters" />
                  </Field>
                  <FieldRow>
                    <Field label="Birth weight (kg)" style={{ flex: 1 }}>
                      <Input value={c.birthWt} onChangeText={(v) => patchCalf(c.key, { birthWt: v })} keyboardType="numeric" placeholder="36" />
                    </Field>
                    <Field label="Coat colour" style={{ flex: 1 }}>
                      <Input value={c.coat} onChangeText={(v) => patchCalf(c.key, { coat: v })} placeholder="Black & White" />
                    </Field>
                  </FieldRow>
                  <Field
                    label="Condition at birth"
                    help="Goes onto the calf's own record. A weak calf found early is a calf that survives."
                  >
                    <Picker
                      value={c.health}
                      onChange={(v) => patchCalf(c.key, { health: v as CalfRow["health"] })}
                      options={["Healthy", "Weak", "Needs Attention", "Critical"]}
                    />
                  </Field>
                  <CalfPhotoField value={c.photo} onChange={(a) => patchCalf(c.key, { photo: a })} />
                </>
              )}
              {calves.length > 1 ? (
                <Button
                  label={`Remove calf ${i + 1}`}
                  variant="outline"
                  onPress={() => setCalves((cs) => cs.filter((x) => x.key !== c.key))}
                />
              ) : null}
            </React.Fragment>
          ))}
          <Button
            label="Add another calf (twins)"
            variant="outline"
            icon="plus"
            onPress={() => setCalves((cs) => [...cs, blankCalf()])}
          />
        </>
      ) : null}

      {error ? <Banner tone="danger">{error}</Banner> : null}

      <OfflineNotice />
      <Button
        label={mutation.isPending ? "Submitting…" : "Submit calving"}
        disabled={mutation.isPending || !dam}
        loading={mutation.isPending}
        onPress={handleSubmit}
      />
    </Screen>
  );
}
