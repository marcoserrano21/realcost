/** Pure easing, interpolation, and motion helpers for hours transitions. Import-free for Node tests. */

export const HOURS_MOTION_DURATION_MS = 600;

export type MotionSetting = "system" | "full" | "reduced";

export type HoursAnimationStep = {
  value: number;
  done: boolean;
};

export function sanitizeHours(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function clampProgress(elapsedMs: number, durationMs = HOURS_MOTION_DURATION_MS): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  if (elapsedMs >= durationMs) return 1;
  return elapsedMs / durationMs;
}

/** Smooth decelerating cubic ease-out on [0, 1] with exact endpoints and no overshoot. */
export function easeOutHours(progress: number): number {
  if (!Number.isFinite(progress) || progress >= 1) return 1;
  if (progress <= 0) return 0;
  return 1 - (1 - progress) ** 3;
}

export function interpolateHours(from: number, to: number, progress: number): number {
  const safeFrom = sanitizeHours(from);
  const safeTo = sanitizeHours(to);
  if (!Number.isFinite(progress) || progress >= 1) return safeTo;
  if (progress <= 0) return safeFrom;
  if (safeFrom === safeTo) return safeTo;
  return safeFrom + (safeTo - safeFrom) * easeOutHours(progress);
}

export function shouldAnimateHours(from: number, to: number, reducedMotion: boolean): boolean {
  return !reducedMotion && sanitizeHours(from) !== sanitizeHours(to);
}

export function stepHoursAnimation(params: {
  from: number;
  to: number;
  elapsedMs: number;
  durationMs?: number;
  reducedMotion?: boolean;
}): HoursAnimationStep {
  const safeFrom = sanitizeHours(params.from);
  const safeTo = sanitizeHours(params.to);
  const durationMs = params.durationMs ?? HOURS_MOTION_DURATION_MS;

  if (params.reducedMotion || safeFrom === safeTo || !Number.isFinite(durationMs) || durationMs <= 0) {
    return { value: safeTo, done: true };
  }

  const progress = clampProgress(params.elapsedMs, durationMs);
  if (progress >= 1) {
    return { value: safeTo, done: true };
  }

  return {
    value: interpolateHours(safeFrom, safeTo, progress),
    done: false,
  };
}

export function resolveHoursReducedMotion(input: {
  appMotion?: MotionSetting | null;
  dataReduceMotion?: string | null;
  systemPrefersReduced?: boolean;
}): boolean {
  if (input.dataReduceMotion === "true") return true;
  if (input.appMotion === "reduced") return true;
  if (input.appMotion === "full") return false;
  return Boolean(input.systemPrefersReduced);
}

/** Deterministic ch width covering start, target, and intermediate formatHours strings. */
export function stableHoursCharWidth(fromHours: number, toHours: number): number {
  const safeFrom = sanitizeHours(fromHours);
  const safeTo = sanitizeHours(toHours);
  const minHours = Math.min(safeFrom, safeTo);
  const maxHours = Math.max(safeFrom, safeTo);

  if (minHours < 10_000 && maxHours >= 10_000) return 9;
  if (maxHours >= 1_000_000) return 7;
  if (maxHours >= 10_000) return 7;
  if (maxHours >= 1) {
    const digits = String(Math.floor(maxHours)).length;
    return Math.max(6, digits + 5);
  }
  return 6;
}
