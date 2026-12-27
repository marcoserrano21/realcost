/** Pure helpers for recipient (/c) reveal browser-history state. Import-free for Node tests. */

export const REVEAL_HISTORY_KEY = "realcostCompareReveal" as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Preserve Next.js App Router history keys while marking the reveal step. */
export function buildRevealHistoryState(currentState: unknown): Record<string, unknown> {
  return {
    ...(isRecord(currentState) ? currentState : {}),
    [REVEAL_HISTORY_KEY]: true,
  };
}

/** Return a shallow copy of history state without the reveal marker. */
export function clearRevealHistoryState(currentState: unknown): Record<string, unknown> {
  if (!isRecord(currentState)) return {};
  const next = { ...currentState };
  delete next[REVEAL_HISTORY_KEY];
  return next;
}

export function isRevealHistoryState(state: unknown): boolean {
  return isRecord(state) && state[REVEAL_HISTORY_KEY] === true;
}

export function shouldRevealFromHistoryState(state: unknown, canReveal: boolean): boolean {
  return canReveal && isRevealHistoryState(state);
}
