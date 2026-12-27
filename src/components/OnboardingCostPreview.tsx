"use client";

import { formatHours } from "@/lib/calc";

const PREVIEW_PRICE = 120;
const PREVIEW_HOURS = 8;

/** Intro proof: renders the final price-to-hours conversion directly. */
export default function OnboardingCostPreview() {
  const hoursLabel = formatHours(PREVIEW_HOURS);

  return (
    <div
      className="cost-preview"
      role="group"
      aria-label="A 120 dollar purchase equals eight hours of work"
    >
      <span className="cost-preview-money" aria-hidden="true">
        <span className="cost-preview-currency">$</span>
        <span>{PREVIEW_PRICE}</span>
      </span>
      <span className="preview-arrow" aria-hidden="true">
        =
      </span>
      <strong
        className="cost-preview-hours hours-value"
        aria-live="polite"
        aria-atomic="true"
      >
        {hoursLabel}
      </strong>
    </div>
  );
}
