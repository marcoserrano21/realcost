"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { formatDinners, formatHours, formatHoursSpoken, formatMoney, formatShifts } from "@/lib/calc";
import type { RealCostResult } from "@/lib/calc";
import {
  HOURS_MOTION_DURATION_MS,
  resolveHoursReducedMotion,
  sanitizeHours,
  shouldAnimateHours,
  stableHoursCharWidth,
  stepHoursAnimation,
} from "@/lib/hoursMotion";
import { getMotionPreference } from "@/lib/preferences";
import LifeSpanGloss from "@/components/LifeSpanGloss";

function readReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  const dataReduceMotion =
    typeof document !== "undefined" ? document.documentElement.getAttribute("data-reduce-motion") : null;
  const appMotion = getMotionPreference();
  const systemPrefersReduced =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  return resolveHoursReducedMotion({ appMotion, dataReduceMotion, systemPrefersReduced });
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  window.addEventListener("realcost:preferences-updated", onStoreChange);
  mq?.addEventListener("change", onStoreChange);
  return () => {
    window.removeEventListener("realcost:preferences-updated", onStoreChange);
    mq?.removeEventListener("change", onStoreChange);
  };
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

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
  const targetHours = sanitizeHours(result.hours);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    getReducedMotionServerSnapshot
  );

  const [prevTarget, setPrevTarget] = useState(targetHours);
  const [prevReduced, setPrevReduced] = useState(reducedMotion);
  const [animation, setAnimation] = useState(() => ({
    from: targetHours,
    to: targetHours,
    current: targetHours,
  }));

  if (reducedMotion && (prevTarget !== targetHours || prevReduced !== reducedMotion)) {
    setPrevTarget(targetHours);
    setPrevReduced(reducedMotion);
    setAnimation({ from: targetHours, to: targetHours, current: targetHours });
  } else if (prevTarget !== targetHours || prevReduced !== reducedMotion) {
    setPrevTarget(targetHours);
    setPrevReduced(reducedMotion);
  }

  const currentHoursRef = useRef(targetHours);

  useEffect(() => {
    if (reducedMotion || !shouldAnimateHours(currentHoursRef.current, targetHours, reducedMotion)) {
      currentHoursRef.current = targetHours;
      return;
    }

    const from = currentHoursRef.current;
    const to = targetHours;
    if (formatHours(from) === formatHours(to)) {
      currentHoursRef.current = to;
      return;
    }

    let rafId = 0;
    let startTime: number | null = null;
    let lastFormatted = formatHours(from);

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const step = stepHoursAnimation({
        from,
        to,
        elapsedMs: now - startTime,
        durationMs: HOURS_MOTION_DURATION_MS,
        reducedMotion: false,
      });
      currentHoursRef.current = step.value;
      const formatted = formatHours(step.value);
      if (step.done || formatted !== lastFormatted) {
        lastFormatted = formatted;
        setAnimation({ from, to, current: step.value });
      }
      if (!step.done) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [targetHours, reducedMotion]);

  const displayedHours = reducedMotion ? targetHours : animation.current;
  const hoursLabel = formatHours(displayedHours);
  const minCharWidth = stableHoursCharWidth(animation.from, targetHours);
  const hoursStyle: CSSProperties = { ["--hours-min-ch" as string]: `${minCharWidth}ch` };
  const workOwner = label ? `${label}'s work` : "your work";
  const liveAnnouncement = `${formatMoney(price)} is ${formatHoursSpoken(result.hours)} of ${workOwner}`;

  return (
    <div className="result-card">
      <span className="text-[var(--subtle)] text-sm tracking-wide result-price-soft">{formatMoney(price)}</span>

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </span>
      <span className="hours-display mt-2" aria-hidden="true">
        <span className="result-hours hours-value tabular-nums" style={hoursStyle}>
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
