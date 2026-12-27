/**
 * Pure rough take-home hourly rate estimator for onboarding and Settings.
 * Import-free so Node tests can run it directly. Values stay ephemeral on device.
 */

export const MAX_ESTIMATED_WAGE = 99_999;

export type RateEstimateMode = "salaried" | "freelance" | "irregular";

export type RateEstimateModeConfig = {
  id: RateEstimateMode;
  label: string;
  hoursPerWeek: number;
  weeksPerYear: number;
  taxPercent: number;
  guidance: string;
};

export const RATE_ESTIMATE_MODES: readonly RateEstimateModeConfig[] = [
  {
    id: "salaried",
    label: "Salaried",
    hoursPerWeek: 40,
    weeksPerYear: 50,
    taxPercent: 25,
    guidance: "Annual pay minus rough taxes, divided by the hours you actually work.",
  },
  {
    id: "freelance",
    label: "Freelance",
    hoursPerWeek: 30,
    weeksPerYear: 46,
    taxPercent: 30,
    guidance: "Include unpaid admin hours and unpaid weeks off. Self-employment tax usually takes a bit more.",
  },
  {
    id: "irregular",
    label: "Irregular",
    hoursPerWeek: 35,
    weeksPerYear: 48,
    taxPercent: 22,
    guidance: "Use a ballpark yearly total from a typical year or last year's return. A rough number is plenty.",
  },
] as const;

export function getRateEstimateModeConfig(mode: RateEstimateMode): RateEstimateModeConfig {
  return RATE_ESTIMATE_MODES.find((item) => item.id === mode) ?? RATE_ESTIMATE_MODES[0];
}

export type TaxPreset = {
  id: string;
  label: string;
  percent: number;
};

export const TAX_PRESETS: readonly TaxPreset[] = [
  { id: "after_tax", label: "Already take-home", percent: 0 },
  { id: "light", label: "~15% tax", percent: 15 },
  { id: "typical", label: "~25% tax", percent: 25 },
  { id: "higher", label: "~32% tax", percent: 32 },
] as const;

export type RateEstimateInput = {
  annualPay: number;
  hoursPerWeek: number;
  weeksPerYear: number;
  taxPercent: number;
};

export type RateEstimateResult = {
  hourlyRate: number;
  estimatedTakeHomeAnnual: number;
  annualHours: number;
  clamped: boolean;
};

export function estimateHourlyRate(input: RateEstimateInput): RateEstimateResult | null {
  const { annualPay, hoursPerWeek, weeksPerYear, taxPercent } = input;
  if (
    !Number.isFinite(annualPay) ||
    !Number.isFinite(hoursPerWeek) ||
    !Number.isFinite(weeksPerYear) ||
    !Number.isFinite(taxPercent)
  ) {
    return null;
  }
  if (annualPay <= 0) return null;
  if (hoursPerWeek <= 0 || hoursPerWeek > 168) return null;
  if (weeksPerYear <= 0 || weeksPerYear > 52) return null;
  if (taxPercent < 0 || taxPercent >= 100) return null;

  const estimatedTakeHomeAnnual = annualPay * (1 - taxPercent / 100);
  const annualHours = hoursPerWeek * weeksPerYear;
  const rawHourly = estimatedTakeHomeAnnual / annualHours;

  if (!Number.isFinite(rawHourly) || rawHourly < 0.01) return null;

  const clamped = rawHourly > MAX_ESTIMATED_WAGE;
  const hourlyRate = Math.round(Math.min(MAX_ESTIMATED_WAGE, rawHourly) * 100) / 100;

  return {
    hourlyRate,
    estimatedTakeHomeAnnual: Math.round(estimatedTakeHomeAnnual),
    annualHours: Math.round(annualHours * 10) / 10,
    clamped,
  };
}

/** Format an estimated hourly rate for a numeric input field (no trailing zeros). */
export function formatEstimatedWage(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "";
  const rounded = Math.round(rate * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, "");
}

/** Display label emphasizing that the figure is an approximate estimate. */
export function formatEstimatedRateLabel(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "";
  const rounded = Math.round(rate * 100) / 100;
  return `~$${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
}
