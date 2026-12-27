"use client";

import { useRef, useState } from "react";
import { clampWage, DEFAULT_UNITS, Units } from "@/lib/calc";
import { DEFAULT_PERSONALIZATION, setPersonalization } from "@/lib/storage";
import {
  formatBucketWage,
  midpointForBucket,
  WAGE_BUCKETS,
  type WageBucketId,
} from "@/lib/wageBuckets";
import OnboardingCostPreview from "@/components/OnboardingCostPreview";
import RateEstimator from "@/components/RateEstimator";
import { track } from "@/lib/analytics";
import { triggerHaptic } from "@/lib/haptics";
import { sanitizeDecimalInput } from "@/lib/numericInput";

const TOTAL_STEPS = 2;

export default function UnitsSetup({
  onDone,
}: {
  onDone: (units: Units) => void;
}) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [wage, setWage] = useState("");
  const [bucket, setBucket] = useState<WageBucketId | null>(null);
  const wageInputRef = useRef<HTMLInputElement>(null);

  const wageNum = parseFloat(wage);
  const canOpen = wageNum > 0;
  const openDisabledReason = !canOpen
    ? wage.trim() === ""
      ? "Pick a range or enter a take-home hourly rate above $0 to open RealCost."
      : "Enter a take-home hourly rate above $0 to open RealCost."
    : null;
  const progress = `${step + 1} of ${TOTAL_STEPS}`;

  const handleBucketSelect = (id: WageBucketId) => {
    triggerHaptic();
    setBucket(id);
    if (id === "custom") {
      setWage("");
      requestAnimationFrame(() => wageInputRef.current?.focus());
      return;
    }
    const mid = midpointForBucket(id);
    if (mid != null) setWage(formatBucketWage(mid));
  };

  const finish = () => {
    if (!canOpen) return;
    const safeWage = clampWage(wageNum);
    if (!(safeWage > 0)) return;
    // Value before commitment: wage is the only gate. Name, focus, and
    // voice stay optional in Settings, with quiet defaults until then.
    setPersonalization(DEFAULT_PERSONALIZATION);
    triggerHaptic([10, 40, 14]);
    track("onboarding_completed", {
      tone: DEFAULT_PERSONALIZATION.tone,
      focus: DEFAULT_PERSONALIZATION.spendingFocus,
    });
    onDone({
      hourlyWage: safeWage,
      shiftHours: DEFAULT_UNITS.shiftHours,
      dinnerCost: DEFAULT_UNITS.dinnerCost,
      dinnerLabel: DEFAULT_UNITS.dinnerLabel,
    });
  };

  const goForward = (next: number) => {
    triggerHaptic();
    setDirection("forward");
    setStep(next);
  };

  const goBack = () => {
    triggerHaptic();
    setDirection("back");
    setStep((currentStep) => Math.max(0, currentStep - 1));
  };

  return (
    <section className="onboarding-shell" aria-labelledby="onboarding-title">
      <div className="onboarding-topbar">
        <span className="brand-mark">RealCost</span>
        <span className="step-count" aria-live="polite">
          {progress}
        </span>
      </div>

      <div className="progress-track" aria-hidden="true">
        <span style={{ ["--fill" as string]: (step + 1) / TOTAL_STEPS }} />
      </div>

      <div className="onboarding-panel">
        <div key={step} className={`onboarding-step-motion dir-${direction}`}>
          {step === 0 && (
            <div className="onboarding-screen onboarding-screen-intro">
              <div className="eyebrow">Same dollars. Different life.</div>
              <OnboardingCostPreview />
              <h1 id="onboarding-title">See the price in your time.</h1>
              <p className="onboarding-copy">
                RealCost turns a price into hours of your life, then asks what it costs someone else.
                One quick rate and you can run your first price.
              </p>
              <button type="button" className="primary-action pressable" onClick={() => goForward(1)}>
                See it differently
              </button>
            </div>
          )}

          {step === 1 && (
            <div className="onboarding-screen">
              <div className="eyebrow">Your private baseline</div>
              <h1 id="onboarding-title">What does one hour of your work bring home?</h1>
              <p className="onboarding-copy">
                Pick a range or enter an exact take-home rate. It stays on this device.
              </p>
              <label className="field-label" id="wage-bucket-label">
                Take-home range
              </label>
              <div
                className="chip-grid chip-grid-compact"
                role="group"
                aria-labelledby="wage-bucket-label"
              >
                {WAGE_BUCKETS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`chip chip-compact pressable${bucket === option.id ? " chip-selected" : ""}`}
                    aria-pressed={bucket === option.id}
                    onClick={() => handleBucketSelect(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {bucket && bucket !== "custom" ? (
                <label className="field-label" htmlFor="hourly-wage">
                  Using midpoint, edit your exact rate anytime in Settings
                </label>
              ) : (
                <label className="field-label" htmlFor="hourly-wage">
                  Exact take-home hourly rate
                </label>
              )}
              <div className="money-field">
                <span aria-hidden="true">$</span>
                <input
                  id="hourly-wage"
                  ref={wageInputRef}
                  autoFocus={bucket === "custom" || bucket === null}
                  inputMode="decimal"
                  placeholder="e.g. 20"
                  value={wage}
                  onChange={(event) => {
                    setBucket("custom");
                    setWage(sanitizeDecimalInput(event.target.value));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && canOpen) finish();
                  }}
                  aria-describedby="wage-note"
                />
                <span>/ hr</span>
              </div>
              <RateEstimator
                idPrefix="onboarding-rate"
                onApply={(formatted) => {
                  triggerHaptic();
                  setBucket("custom");
                  setWage(formatted);
                }}
              />
              <p className="field-note" id="wage-note">
                No account. No bank link. Sharing only sends a price and an hours range, never this
                rate. Personalize later in Settings if you want.
              </p>
              <div className="onboarding-actions">
                <button type="button" className="secondary-action pressable" onClick={goBack}>
                  Back
                </button>
                <button
                  type="button"
                  className="primary-action pressable"
                  disabled={!canOpen}
                  aria-describedby={openDisabledReason ? "onboarding-open-hint" : undefined}
                  onClick={finish}
                >
                  Open RealCost
                </button>
              </div>
              {openDisabledReason ? (
                <p id="onboarding-open-hint" className="field-hint" aria-live="polite">
                  {openDisabledReason}
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
