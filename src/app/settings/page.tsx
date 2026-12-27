"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEFAULT_UNITS } from "@/lib/calc";
import {
  clearAllData,
  resetOnboarding,
  setName as setStoredName,
  setPersonalization,
  setUnits,
} from "@/lib/storage";
import { useDisplayName, usePersonalization, useUnits } from "@/lib/useLocalData";
import type { SpendingFocus, Tone } from "@/lib/storage";
import PersonalizationFields from "@/components/PersonalizationFields";
import RateEstimator from "@/components/RateEstimator";
import UnitPresetFields from "@/components/UnitPresetFields";
import AppearanceControls from "@/components/AppearanceControls";
import { AnalyticsChoiceControl } from "@/components/AnalyticsConsent";
import PageEnter from "@/components/PageEnter";
import ScreenHeader from "@/components/ScreenHeader";
import { SettingsAccordion, SettingsSection } from "@/components/SettingsSection";
import ConfirmDialog from "@/components/ConfirmDialog";
import BounceLoader from "@/components/BounceLoader";
import { TONE_OPTIONS, SPENDING_FOCUS_OPTIONS } from "@/lib/personalizationOptions";
import { sanitizeDecimalInput } from "@/lib/numericInput";

type Baseline = {
  wage: string;
  shiftHours: string;
  dinnerCost: string;
  dinnerLabel: string;
  name: string;
  spendingFocus: SpendingFocus;
  tone: Tone;
};

function SettingsForm({ seed }: { seed: Baseline }) {
  const router = useRouter();
  const [wage, setWage] = useState(seed.wage);
  const [shiftHours, setShiftHours] = useState(seed.shiftHours);
  const [dinnerCost, setDinnerCost] = useState(seed.dinnerCost);
  const [dinnerLabel, setDinnerLabel] = useState(seed.dinnerLabel);
  const [name, setName] = useState(seed.name);
  const [spendingFocus, setSpendingFocus] = useState<SpendingFocus>(seed.spendingFocus);
  const [tone, setTone] = useState<Tone>(seed.tone);
  const [saved, setSaved] = useState(false);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [baseline, setBaseline] = useState<Baseline>(seed);
  const [confirmAction, setConfirmAction] = useState<"reset" | "replay" | null>(null);

  const wageNum = parseFloat(wage);
  const dirty =
    wage !== baseline.wage ||
    shiftHours !== baseline.shiftHours ||
    dinnerCost !== baseline.dinnerCost ||
    dinnerLabel !== baseline.dinnerLabel ||
    name !== baseline.name ||
    spendingFocus !== baseline.spendingFocus ||
    tone !== baseline.tone;
  const canSave = wageNum > 0 && dirty;
  const toneLabel = TONE_OPTIONS.find((o) => o.value === tone)?.label ?? "Gently";
  const focusLabel = SPENDING_FOCUS_OPTIONS.find((o) => o.value === spendingFocus)?.label ?? "Not sure";
  const dinnerName = dinnerLabel.trim() || "dinner out";

  const handleSave = () => {
    if (!canSave) return;
    const next: Baseline = {
      wage: String(wageNum),
      shiftHours: String(parseFloat(shiftHours) || DEFAULT_UNITS.shiftHours),
      dinnerCost: String(parseFloat(dinnerCost) || DEFAULT_UNITS.dinnerCost),
      dinnerLabel: dinnerLabel.trim() || DEFAULT_UNITS.dinnerLabel || "dinner out",
      name,
      spendingFocus,
      tone,
    };
    setUnits({
      hourlyWage: wageNum,
      shiftHours: parseFloat(next.shiftHours),
      dinnerCost: parseFloat(next.dinnerCost),
      dinnerLabel: next.dinnerLabel,
    });
    setStoredName(name);
    setPersonalization({ spendingFocus, tone });
    setWage(next.wage);
    setShiftHours(next.shiftHours);
    setDinnerCost(next.dinnerCost);
    setDinnerLabel(next.dinnerLabel);
    setBaseline(next);
    window.dispatchEvent(new Event("realcost:units-updated"));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleReset = () => setConfirmAction("reset");

  const handleRedoOnboarding = () => setConfirmAction("replay");

  const runConfirmAction = () => {
    if (confirmAction === "reset") {
      clearAllData();
      window.dispatchEvent(new Event("realcost:units-updated"));
      setConfirmAction(null);
      router.replace("/");
      return;
    }
    if (confirmAction === "replay") {
      resetOnboarding();
      window.dispatchEvent(new Event("realcost:units-updated"));
      setConfirmAction(null);
      router.replace("/");
    }
  };

  return (
    <main className="screen-shell settings-shell">
      <PageEnter className="w-full max-w-sm flex flex-col gap-4 items-center">
        <ScreenHeader title="Settings" />

        <SettingsSection title="Your rate" description="Powers every RealCost calculation on this device. Edit your exact hourly rate anytime.">
          <label className="field-label" htmlFor="settings-wage">
            Take-home hourly
          </label>
          <div className="money-field money-field-compact">
            <span aria-hidden="true">$</span>
            <input
              id="settings-wage"
              inputMode="decimal"
              pattern="[0-9]*[.]?[0-9]*"
              value={wage}
              onChange={(e) => setWage(sanitizeDecimalInput(e.target.value))}
            />
            <span>/ hr</span>
          </div>
          <RateEstimator
            idPrefix="settings-rate"
            compact
            onApply={(formatted) => {
              setWage(formatted);
            }}
          />
          <label className="field-label" htmlFor="settings-name">
            Name <span style={{ color: "var(--subtle)", fontWeight: 400 }}>(optional)</span>
          </label>
          <input
            id="settings-name"
            className="text-field text-field-compact"
            placeholder="e.g. Maya"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </SettingsSection>

        <SettingsSection title="References">
          <SettingsAccordion
            title="Shift & spend units"
            summary={`${shiftHours}h shift · $${dinnerCost || "0"} ${dinnerName}`}
            open={unitsOpen}
            onToggle={() => setUnitsOpen((v) => !v)}
          >
            <UnitPresetFields
              shiftHours={shiftHours}
              dinnerCost={dinnerCost}
              dinnerLabel={dinnerLabel}
              onShiftChange={(v) => setShiftHours(sanitizeDecimalInput(v))}
              onDinnerChange={(v) => setDinnerCost(sanitizeDecimalInput(v))}
              onDinnerLabelChange={setDinnerLabel}
            />
          </SettingsAccordion>
        </SettingsSection>

        <SettingsSection title="Look & feel" description="Theme and motion apply instantly.">
          <AppearanceControls />
        </SettingsSection>

        <SettingsSection title="Analytics" description="Optional Google Analytics, only with your consent.">
          <AnalyticsChoiceControl />
        </SettingsSection>

        <SettingsSection title="How sharing works">
          <p className="settings-inline-note">A link carries the price and an hours range, like about 3 to 5 hours. Never your wage or exact hours. Your friend works out their own number on their device. A reply only updates your Shared list when you open their reply link on this device. Your wage and history do not sync to a server; limited product-usage events go to RealCost&apos;s first-party endpoint, and to Google Analytics only if you accept, always excluding wages, names, hours, and purchase amounts.</p>
        </SettingsSection>

        <SettingsSection title="Voice">
          <SettingsAccordion
            title="Personalization"
            summary={`${focusLabel} · ${toneLabel}`}
            open={voiceOpen}
            onToggle={() => setVoiceOpen((v) => !v)}
          >
            <PersonalizationFields
              compact
              spendingFocus={spendingFocus}
              tone={tone}
              onFocusChange={setSpendingFocus}
              onToneChange={setTone}
            />
          </SettingsAccordion>
        </SettingsSection>

        <div
          className={`settings-save-float${dirty || saved ? " is-visible" : ""}`}
          aria-hidden={!(dirty || saved)}
        >
          <button
            type="button"
            className="primary-action pressable w-full"
            disabled={!canSave && !saved}
            onClick={handleSave}
          >
            {saved ? "Saved" : "Save changes"}
          </button>
        </div>

        <SettingsSection title="Legal & trust">
          <nav className="settings-link-list" aria-label="Legal">
            <Link href="/legal/terms" className="settings-link-row pressable">
              <span>Terms of Use</span>
              <span aria-hidden="true">›</span>
            </Link>
            <Link href="/legal/privacy" className="settings-link-row pressable">
              <span>Privacy Notice</span>
              <span aria-hidden="true">›</span>
            </Link>
          </nav>
          <p className="settings-inline-note">
            Your wage stays in this browser. Default shares never include your rate or name.
          </p>
        </SettingsSection>

        <SettingsSection title="Device">
          <button type="button" className="secondary-action pressable w-full" onClick={handleRedoOnboarding}>
            Replay onboarding
          </button>
          <button type="button" className="destructive-action pressable w-full" onClick={handleReset}>
            Reset RealCost
          </button>
        </SettingsSection>
      </PageEnter>
      <ConfirmDialog
        open={confirmAction === "reset"}
        title="Reset RealCost?"
        body="This clears your rate, history, and comparisons from this device. You can’t undo it."
        confirmLabel="Reset everything"
        onConfirm={runConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
      <ConfirmDialog
        open={confirmAction === "replay"}
        title="Replay onboarding?"
        body="Your history stays. You’ll set your rate and voice again."
        confirmLabel="Replay"
        destructive={false}
        onConfirm={runConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </main>
  );
}

export default function SettingsPage() {
  const units = useUnits();
  const storedName = useDisplayName();
  const personalization = usePersonalization();
  if (units === undefined) {
    return (
      <main className="screen-shell">
        <BounceLoader label="Loading Settings" />
      </main>
    );
  }
  const seed: Baseline = {
    wage: units ? String(units.hourlyWage) : "",
    shiftHours: units ? String(units.shiftHours) : String(DEFAULT_UNITS.shiftHours),
    dinnerCost: units ? String(units.dinnerCost) : String(DEFAULT_UNITS.dinnerCost),
    dinnerLabel: units?.dinnerLabel?.trim() || DEFAULT_UNITS.dinnerLabel || "dinner out",
    name: storedName,
    spendingFocus: personalization.spendingFocus,
    tone: personalization.tone,
  };
  return <SettingsForm seed={seed} />;
}
