"use client";

import { useRef, useState } from "react";
import {
  estimateHourlyRate,
  formatEstimatedRateLabel,
  formatEstimatedWage,
  getRateEstimateModeConfig,
  RATE_ESTIMATE_MODES,
  TAX_PRESETS,
  type RateEstimateMode,
} from "@/lib/rateEstimator";
import { sanitizeDecimalInput, sanitizeIntegerInput } from "@/lib/numericInput";
import { nextRadioIndex } from "@/lib/rovingRadio";

export default function RateEstimator({
  idPrefix,
  onApply,
  compact = false,
}: {
  idPrefix: string;
  onApply: (formattedWage: string) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const modeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [mode, setMode] = useState<RateEstimateMode>("salaried");
  const [annualPay, setAnnualPay] = useState("");
  const [hoursPerWeek, setHoursPerWeek] = useState(String(RATE_ESTIMATE_MODES[0].hoursPerWeek));
  const [weeksPerYear, setWeeksPerYear] = useState(String(RATE_ESTIMATE_MODES[0].weeksPerYear));
  const [taxPercent, setTaxPercent] = useState(RATE_ESTIMATE_MODES[0].taxPercent);

  const modeConfig = getRateEstimateModeConfig(mode);
  const annualNum = parseFloat(annualPay);
  const hoursNum = parseFloat(hoursPerWeek);
  const weeksNum = parseFloat(weeksPerYear);
  const estimate = estimateHourlyRate({
    annualPay: annualNum,
    hoursPerWeek: hoursNum,
    weeksPerYear: weeksNum,
    taxPercent,
  });

  const panelId = `${idPrefix}-panel`;
  const selectMode = (nextMode: RateEstimateMode) => {
    const config = getRateEstimateModeConfig(nextMode);
    setMode(nextMode);
    setHoursPerWeek(String(config.hoursPerWeek));
    setWeeksPerYear(String(config.weeksPerYear));
    setTaxPercent(config.taxPercent);
  };

  let emptyHint = "Enter a rough yearly total above to estimate your hourly rate.";
  if (annualNum > 0) {
    if (!(hoursNum > 0) || hoursNum > 168) {
      emptyHint = "Enter hours per week between 1 and 168.";
    } else if (!(weeksNum > 0) || weeksNum > 52) {
      emptyHint = "Enter weeks per year between 1 and 52.";
    } else {
      emptyHint = "Enter realistic numbers above to calculate a rough rate.";
    }
  }

  return (
    <div className={`rate-estimator${compact ? " rate-estimator-compact" : ""}`}>
      <button
        type="button"
        className="rate-estimator-trigger pressable"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span>Not sure? Estimate my rate</span>
        <span className={`settings-chevron${open ? " is-open" : ""}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
            <path
              d="M6 9l6 6 6-6"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>

      {open ? (
        <div id={panelId} className="rate-estimator-card">
          <div className="segmented" role="radiogroup" aria-label="Income type">
            {RATE_ESTIMATE_MODES.map((item, index) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    modeRefs.current[index] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  tabIndex={active ? 0 : -1}
                  className={`segmented-item pressable${active ? " is-active" : ""}`}
                  onClick={() => selectMode(item.id)}
                  onKeyDown={(e) => {
                    const next = nextRadioIndex(e.key, index, RATE_ESTIMATE_MODES.length);
                    if (next == null) return;
                    e.preventDefault();
                    selectMode(RATE_ESTIMATE_MODES[next].id);
                    modeRefs.current[next]?.focus();
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <p className="rate-estimator-guidance">{modeConfig.guidance}</p>

          <div className="rate-estimator-field">
            <label className="field-label" htmlFor={`${idPrefix}-annual`}>
              Rough yearly pay
            </label>
            <div className="money-field money-field-compact">
              <span aria-hidden="true">$</span>
              <input
                id={`${idPrefix}-annual`}
                inputMode="numeric"
                placeholder="e.g. 60000"
                value={annualPay}
                onChange={(e) => setAnnualPay(sanitizeIntegerInput(e.target.value))}
              />
              <span>/ yr</span>
            </div>
          </div>

          <div className="rate-estimator-grid">
            <div className="rate-estimator-field">
              <label className="field-label" htmlFor={`${idPrefix}-hours`}>
                Hours / week
              </label>
              <input
                id={`${idPrefix}-hours`}
                className="text-field text-field-compact tabular-nums"
                inputMode="decimal"
                placeholder="40"
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(sanitizeDecimalInput(e.target.value))}
              />
            </div>

            <div className="rate-estimator-field">
              <label className="field-label" htmlFor={`${idPrefix}-weeks`}>
                Weeks / year
              </label>
              <input
                id={`${idPrefix}-weeks`}
                className="text-field text-field-compact tabular-nums"
                inputMode="numeric"
                placeholder="50"
                value={weeksPerYear}
                onChange={(e) => setWeeksPerYear(sanitizeIntegerInput(e.target.value).slice(0, 2))}
              />
            </div>
          </div>

          <div className="rate-estimator-field">
            <span className="field-label" id={`${idPrefix}-tax-label`}>
              After-tax rough cut
            </span>
            <div
              className="chip-grid chip-grid-compact"
              role="group"
              aria-labelledby={`${idPrefix}-tax-label`}
            >
              {TAX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`chip chip-compact pressable${taxPercent === preset.percent ? " chip-selected" : ""}`}
                  aria-pressed={taxPercent === preset.percent}
                  onClick={() => setTaxPercent(preset.percent)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rate-estimator-result" aria-live="polite">
            {estimate ? (
              <>
                <p className="rate-estimator-value tabular-nums">
                  Rough take-home: <strong>{formatEstimatedRateLabel(estimate.hourlyRate)} / hr</strong>
                </p>
                <p className="rate-estimator-note">
                  {estimate.clamped
                    ? "Capped at our max hourly input. Rough ballpark only — stays on this device."
                    : "Rough ballpark only. Stays on this device and never gets shared."}
                </p>
              </>
            ) : (
              <p className="rate-estimator-note">{emptyHint}</p>
            )}
          </div>

          <div className="rate-estimator-actions">
            <button
              type="button"
              className="primary-action pressable"
              disabled={!estimate}
              onClick={() => {
                if (!estimate) return;
                onApply(formatEstimatedWage(estimate.hourlyRate));
                setOpen(false);
              }}
            >
              {estimate ? `Use ${formatEstimatedRateLabel(estimate.hourlyRate)}/hr` : "Use this rate"}
            </button>
            <button
              type="button"
              className="secondary-action pressable"
              onClick={() => setOpen(false)}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
