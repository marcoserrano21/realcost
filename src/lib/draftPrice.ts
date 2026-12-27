export const DRAFT_PRICE_KEY = "realcost:draft_price";

const MAX_PRICE = 999_999_999;

export type StorageLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

let memoryDraft = "";

/** Whole-dollar price sanitizer (kept import-free for Node strip-types tests). */
function sanitizeWholePrice(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  const capped = digits.slice(0, String(MAX_PRICE).length);
  const n = parseInt(capped, 10);
  if (!Number.isFinite(n) || n <= 0) return "";
  return String(Math.min(MAX_PRICE, n));
}

function resolveStore(store?: StorageLike | null): StorageLike | null {
  if (store !== undefined) return store;
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Read the persisted Home draft price (empty string if absent or <= 0). */
export function getDraftPrice(store?: StorageLike | null): string {
  const target = resolveStore(store);
  let raw: string | null = null;
  if (target) {
    try {
      raw = target.getItem(DRAFT_PRICE_KEY);
    } catch {
      raw = memoryDraft;
    }
  } else {
    raw = store === null ? "" : memoryDraft;
  }
  return sanitizeWholePrice(raw ?? "");
}

/** Persist the Home draft price (clears when empty or <= 0). */
export function setDraftPrice(raw: string, store?: StorageLike | null): string {
  const valid = sanitizeWholePrice(raw);
  const target = resolveStore(store);
  if (valid) {
    memoryDraft = valid;
    if (target) {
      try {
        target.setItem(DRAFT_PRICE_KEY, valid);
      } catch {
        // private mode / quota: memoryDraft keeps state for this session
      }
    }
    return valid;
  }
  clearDraftPrice(store);
  return "";
}

/** Clear the persisted Home draft price so Reset/Replay never resurrects it. */
export function clearDraftPrice(store?: StorageLike | null): void {
  memoryDraft = "";
  const target = resolveStore(store);
  if (target) {
    try {
      target.removeItem(DRAFT_PRICE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}
