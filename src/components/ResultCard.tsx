"use client";

import { formatDinners, formatHours, formatHoursSpoken, formatMoney, formatShifts } from "@/lib/calc";
import type { RealCostResult } from "@/lib/calc";
import LifeSpanGloss from "@/components/LifeSpanGloss";

export default function ResultCard({
  price,
  result,
  label,
  dinnerLabel,
}: {
  price: number;
  result: RealCostResult;
  label?: string;
  dinnerLabel?: string;
}) {
  const dinnerName = dinnerLabel ?? "dinner";
  const hoursLabel = formatHours(result.hours);
  const workOwner = label ? `${label}'s work` : "your work";
  const liveAnnouncement = `${formatMoney(price)} is ${formatHoursSpoken(result.hours)} of ${workOwner}`;

  return (
    <div className="result-card">
      <span className="text-[var(--subtle)] text-sm tracking-wide result-price-soft">{formatMoney(price)}</span>

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </span>
      <span className="hours-display mt-2" aria-hidden="true">
        <span key={hoursLabel} className="result-hours hours-value">
          {hoursLabel}
        </span>
      </span>
      <span className="text-[var(--subtle)] text-sm" aria-hidden="true">
        of {workOwner}
      </span>
      <LifeSpanGloss hours={result.hours} className="result-life-span" />

      <p className="text-[var(--subtle)] text-xs text-center mt-2" style={{ margin: 0 }}>
        Based on your take-home hourly rate. Actual hours and income can vary.
      </p>
      <div className="result-metrics flex gap-4 text-[var(--muted)] text-sm mt-2 flex-wrap justify-center">
        <span>{formatShifts(result.shifts)}</span>
        <span className="text-[var(--border)]" aria-hidden="true">·</span>
        <span>{formatDinners(result.dinners, dinnerName)}</span>
      </div>
    </div>
  );
}
