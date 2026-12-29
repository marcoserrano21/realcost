"use client";

import { useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEFAULT_UNITS } from "@/lib/calc";
import {
  MAX_BACKUP_BYTES,
  backupFilename,
  buildBackup,
  parseAndValidateBackup,
  restoreBackup,
  serializeBackup,
  type BackupSummary,
  type RealCostBackup,
} from "@/lib/backup";
import {
  clearAllData,
  resetOnboarding,
  setName as setStoredName,
  setUnits,
} from "@/lib/storage";
import { useDisplayName, useUnits } from "@/lib/useLocalData";
import RateEstimator from "@/components/RateEstimator";
import UnitPresetFields from "@/components/UnitPresetFields";
import AppearanceControls from "@/components/AppearanceControls";
import { AnalyticsChoiceControl } from "@/components/AnalyticsConsent";
import PageEnter from "@/components/PageEnter";
import ScreenHeader from "@/components/ScreenHeader";
import { SettingsAccordion, SettingsSection } from "@/components/SettingsSection";
import ConfirmDialog from "@/components/ConfirmDialog";
import BounceLoader from "@/components/BounceLoader";
import { sanitizeDecimalInput } from "@/lib/numericInput";

type Baseline = {
  wage: string;
  shiftHours: string;
  dinnerCost: string;
  dinnerLabel: string;
  name: string;
};

function SettingsForm({ seed }: { seed: Baseline }) {
  const router = useRouter();
  const [wage, setWage] = useState(seed.wage);
  const [shiftHours, setShiftHours] = useState(seed.shiftHours);
  const [dinnerCost, setDinnerCost] = useState(seed.dinnerCost);
  const [dinnerLabel, setDinnerLabel] = useState(seed.dinnerLabel);
  const [name, setName] = useState(seed.name);
  const [saved, setSaved] = useState(false);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [baseline, setBaseline] = useState<Baseline>(seed);
  const [confirmAction, setConfirmAction] = useState<"reset" | "replay" | "export" | "import" | null>(null);
  const [pendingImport, setPendingImport] = useState<{ backup: RealCostBackup; summary: BackupSummary } | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{ tone: "status" | "error"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const wageNum = parseFloat(wage);
  const dirty =
    wage !== baseline.wage ||
    shiftHours !== baseline.shiftHours ||
    dinnerCost !== baseline.dinnerCost ||
    dinnerLabel !== baseline.dinnerLabel ||
    name !== baseline.name;
  const canSave = wageNum > 0 && dirty;
  const dinnerName = dinnerLabel.trim() || "dinner out";

  const handleSave = () => {
    if (!canSave) return;
    const next: Baseline = {
      wage: String(wageNum),
      shiftHours: String(parseFloat(shiftHours) || DEFAULT_UNITS.shiftHours),
      dinnerCost: String(parseFloat(dinnerCost) || DEFAULT_UNITS.dinnerCost),
      dinnerLabel: dinnerLabel.trim() || DEFAULT_UNITS.dinnerLabel || "dinner out",
      name,
    };
    setUnits({
      hourlyWage: wageNum,
      shiftHours: parseFloat(next.shiftHours),
      dinnerCost: parseFloat(next.dinnerCost),
      dinnerLabel: next.dinnerLabel,
    });
    setStoredName(name);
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

  const handleExportRequest = () => {
    setBackupFeedback(null);
    setConfirmAction("export");
  };

  const handleImportTrigger = () => {
    setBackupFeedback(null);
    fileInputRef.current?.click();
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setBackupFeedback({ tone: "error", text: "That file is too large. Backups must be under 5 MB." });
      return;
    }
    try {
      const text = await file.text();
      const result = parseAndValidateBackup(text);
      if (!result.ok) {
        setBackupFeedback({ tone: "error", text: result.error });
        return;
      }
      setPendingImport({ backup: result.backup, summary: result.summary });
      setConfirmAction("import");
    } catch {
      setBackupFeedback({ tone: "error", text: "Could not read that file. Please try again." });
    }
  };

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
      return;
    }
    if (confirmAction === "export") {
      try {
        const json = serializeBackup(buildBackup());
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = backupFilename();
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setBackupFeedback({ tone: "status", text: "Backup downloaded to this device." });
      } catch {
        setBackupFeedback({ tone: "error", text: "Could not create a backup file on this device." });
      }
      setConfirmAction(null);
      return;
    }
    if (confirmAction === "import" && pendingImport) {
      try {
        const { backup } = pendingImport;
        restoreBackup(backup);
        const restoredUnits = backup.data.units;
        const nextBaseline: Baseline = {
          wage: restoredUnits ? String(restoredUnits.hourlyWage) : "",
          shiftHours: restoredUnits ? String(restoredUnits.shiftHours) : String(DEFAULT_UNITS.shiftHours),
          dinnerCost: restoredUnits ? String(restoredUnits.dinnerCost) : String(DEFAULT_UNITS.dinnerCost),
          dinnerLabel: restoredUnits?.dinnerLabel?.trim() || DEFAULT_UNITS.dinnerLabel || "dinner out",
          name: backup.data.name,
        };
        setWage(nextBaseline.wage);
        setShiftHours(nextBaseline.shiftHours);
        setDinnerCost(nextBaseline.dinnerCost);
        setDinnerLabel(nextBaseline.dinnerLabel);
        setName(nextBaseline.name);
        setBaseline(nextBaseline);
        setBackupFeedback({ tone: "status", text: "Backup restored on this device." });
      } catch {
        setBackupFeedback({ tone: "error", text: "Could not restore that backup on this device." });
      }
      setPendingImport(null);
      setConfirmAction(null);
    }
  };

  const importBody = pendingImport
    ? `This replaces your current local data on this device (${pendingImport.summary.hasRate ? "saved rate" : "no saved rate"}, ${pendingImport.summary.decisionCount} decision${pendingImport.summary.decisionCount === 1 ? "" : "s"}, ${pendingImport.summary.comparisonCount} comparison${pendingImport.summary.comparisonCount === 1 ? "" : "s"}). You can’t undo it.`
    : "This replaces your current local data on this device.";

  return (
    <main id="main-content" tabIndex={-1} className="screen-shell settings-shell">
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

        <SettingsSection
          title="Backup & restore"
          description="Save a JSON copy of your local data or restore one on this device."
        >
          <p className="settings-inline-note">
            Your file stays yours and is never uploaded. Your hourly rate is included only inside your own backup file.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void handleImportFile(e)}
          />
          <button type="button" className="secondary-action pressable w-full" onClick={handleExportRequest}>
            Export backup (JSON)
          </button>
          <button type="button" className="secondary-action pressable w-full" onClick={handleImportTrigger}>
            Import backup
          </button>
          {backupFeedback ? (
            <p
              className={`settings-backup-status${backupFeedback.tone === "error" ? " is-error" : ""}`}
              role={backupFeedback.tone === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {backupFeedback.text}
            </p>
          ) : null}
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
        open={confirmAction === "export"}
        title="Export your local data?"
        body="This downloads a readable JSON file with your take-home rate, name, decision history, comparisons, and appearance settings. Keep it private—anyone with the file can see your rate."
        confirmLabel="Download JSON"
        destructive={false}
        onConfirm={runConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
      <ConfirmDialog
        open={confirmAction === "import" && pendingImport !== null}
        title="Restore this backup?"
        body={importBody}
        confirmLabel="Restore backup"
        destructive={false}
        onConfirm={runConfirmAction}
        onCancel={() => {
          setPendingImport(null);
          setConfirmAction(null);
        }}
      />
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
        body="Your history stays. You’ll set your rate again."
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
  if (units === undefined) {
    return (
      <main id="main-content" tabIndex={-1} className="screen-shell">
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
  };
  return <SettingsForm seed={seed} />;
}
