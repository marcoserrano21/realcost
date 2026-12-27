import { DEFAULT_UNITS, type Units } from "./calc";
import { isHoursBandId, type HoursBandId } from "./sharing";
import {
  clearDraftPrice as removeDraftPrice,
  getDraftPrice as readDraftPrice,
  setDraftPrice as writeDraftPrice,
} from "./draftPrice";

const UNITS_KEY = "realcost:units";
const LOG_KEY = "realcost:log";
const NAME_KEY = "realcost:name";
const PERSONALIZATION_KEY = "realcost:personalization";
const COMPARISON_LOG_KEY = "realcost:comparisons";
const WELCOME_SEEN_KEY = "realcost:welcome_seen";
/** Removed share-privacy setting. Cleared on load so a stale opt-in cannot linger. */
const LEGACY_SHARE_PRIVACY_KEY = "realcost:share_privacy";

export type SpendingFocus =
  | "shopping"
  | "eating_out"
  | "subscriptions"
  | "big_purchases"
  | "impulse"
  | "unsure";

export type PurchaseCategory =
  | "shopping"
  | "food"
  | "subscriptions"
  | "entertainment"
  | "travel"
  | "tech"
  | "others";

export type Personalization = {
  spendingFocus: SpendingFocus;
};

export const DEFAULT_PERSONALIZATION: Personalization = {
  spendingFocus: "unsure",
};

const VALID_SPENDING_FOCUSES: readonly SpendingFocus[] = [
  "shopping",
  "eating_out",
  "subscriptions",
  "big_purchases",
  "impulse",
  "unsure",
];

export function notifyClientStore() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("realcost:store"));
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `rc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getPersonalization(): Personalization | null {
  if (typeof window === "undefined") return null;
  const parsed = safeParse<Record<string, unknown>>(window.localStorage.getItem(PERSONALIZATION_KEY));
  if (!parsed) return null;
  // Legacy `tone` field is intentionally ignored without deleting or rewriting the stored key.
  const spendingFocus = VALID_SPENDING_FOCUSES.includes(parsed.spendingFocus as SpendingFocus)
    ? (parsed.spendingFocus as SpendingFocus)
    : DEFAULT_PERSONALIZATION.spendingFocus;
  return { spendingFocus };
}

export function setPersonalization(personalization: Personalization) {
  if (typeof window === "undefined") return;
  const next: Personalization = { spendingFocus: personalization.spendingFocus };
  window.localStorage.setItem(PERSONALIZATION_KEY, JSON.stringify(next));
  notifyClientStore();
}

export function getUnits(): Units | null {
  if (typeof window === "undefined") return null;
  const parsed = safeParse<Partial<Units>>(window.localStorage.getItem(UNITS_KEY));
  if (!parsed) return null;
  return { ...DEFAULT_UNITS, ...parsed } as Units;
}

export function setUnits(units: Units) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(UNITS_KEY, JSON.stringify(units));
  notifyClientStore();
}

export function localRaw(key: string): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(key) ?? "";
}

export const STORAGE_KEYS = {
  units: UNITS_KEY,
  name: NAME_KEY,
  personalization: PERSONALIZATION_KEY,
  log: LOG_KEY,
  comparisons: COMPARISON_LOG_KEY,
  welcome: WELCOME_SEEN_KEY,
} as const;

export function getName(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(NAME_KEY) ?? "";
}

export function setName(name: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(NAME_KEY, name);
  notifyClientStore();
}

export type Choice = "bought" | "skipped" | "thinking";

export type LogEntry = {
  id: string;
  price: number;
  hours: number;
  choice: Choice;
  timestamp: number;
  /** Legacy fields kept read-only so old entries still display in History. */
  category?: PurchaseCategory;
  categoryLabel?: string;
};

export type NewLogEntryInput = {
  id?: string;
  price: number;
  hours: number;
  choice: Choice;
  timestamp: number;
};

function normalizeLog(entries: Partial<LogEntry>[]): LogEntry[] {
  let mutated = false;
  const next = entries.map((entry) => {
    if (entry.id && typeof entry.price === "number" && typeof entry.hours === "number" && entry.choice) {
      return entry as LogEntry;
    }
    mutated = true;
    const normalized: LogEntry = {
      id: entry.id || newId(),
      price: Number(entry.price) || 0,
      hours: Number(entry.hours) || 0,
      choice: (entry.choice as Choice) || "thinking",
      timestamp: Number(entry.timestamp) || Date.now(),
    };
    if (entry.category !== undefined) {
      normalized.category = entry.category;
    }
    if (entry.categoryLabel !== undefined) {
      normalized.categoryLabel = entry.categoryLabel;
    }
    return normalized;
  });
  if (mutated && typeof window !== "undefined") {
    window.localStorage.setItem(LOG_KEY, JSON.stringify(next));
  }
  return next;
}

export function getLog(): LogEntry[] {
  if (typeof window === "undefined") return [];
  const parsed = safeParse<Partial<LogEntry>[]>(window.localStorage.getItem(LOG_KEY)) ?? [];
  return normalizeLog(parsed);
}

export function addLogEntry(entry: NewLogEntryInput): LogEntry {
  // Never write category/categoryLabel on new entries; legacy entries keep theirs via normalizeLog.
  const full: LogEntry = {
    id: entry.id || newId(),
    price: entry.price,
    hours: entry.hours,
    choice: entry.choice,
    timestamp: entry.timestamp,
  };
  if (typeof window === "undefined") return full;
  const log = getLog();
  log.push(full);
  window.localStorage.setItem(LOG_KEY, JSON.stringify(log));
  notifyClientStore();
  return full;
}

/** One-shot rule: Home never rewrites; History may change the decision later. */
export function updateLogChoice(id: string, choice: Choice): LogEntry | null {
  if (typeof window === "undefined") return null;
  const log = getLog();
  const index = log.findIndex((entry) => entry.id === id);
  if (index < 0) return null;
  log[index] = { ...log[index], choice };
  window.localStorage.setItem(LOG_KEY, JSON.stringify(log));
  notifyClientStore();
  return log[index];
}

export function deleteLogEntry(id: string): boolean {
  if (typeof window === "undefined") return false;
  const log = getLog();
  const next = log.filter((entry) => entry.id !== id);
  if (next.length === log.length) return false;
  window.localStorage.setItem(LOG_KEY, JSON.stringify(next));
  notifyClientStore();
  return true;
}

function startOfWeek(ts: number): number {
  const d = new Date(ts);
  const day = (d.getDay() + 6) % 7; // Mon = 0
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - day);
  return d.getTime();
}

/** Calendar week (Mon–Sun). */
export function getWeekSummary(now = Date.now()) {
  const log = getLog();
  const weekStart = startOfWeek(now);
  const thisWeek = log.filter((entry) => entry.timestamp >= weekStart);
  const skipped = thisWeek.filter((entry) => entry.choice === "skipped");
  const considered = thisWeek.length;
  const skippedTotal = skipped.reduce((sum, entry) => sum + entry.price, 0);
  const skippedHours = skipped.reduce((sum, entry) => sum + entry.hours, 0);
  return { considered, skippedCount: skipped.length, skippedTotal, skippedHours };
}

export type ComparisonRole = "sent" | "received";

export type ComparisonEntry = {
  id: string;
  price: number;
  hours: number;
  role: ComparisonRole;
  peerName?: string;
  peerHours?: number;
  /** Friend's hours as a band id from their reply link. Never exact hours. */
  peerBand?: HoursBandId;
  /** Receiver's take-home rate — local only, never shared in URLs. */
  myRate?: number;
  /** Opaque id embedded in share links for the reaction loop. */
  shareId?: string;
  /** When a friend opened / replied to this sent share. */
  seenAt?: number;
  timestamp: number;
  note?: string;
};

function normalizeComparisons(entries: Partial<ComparisonEntry>[]): ComparisonEntry[] {
  let mutated = false;
  const next = entries.map((entry) => {
    if (entry.id && typeof entry.price === "number" && typeof entry.hours === "number" && entry.role) {
      return entry as ComparisonEntry;
    }
    mutated = true;
    return {
      id: entry.id || newId(),
      price: Number(entry.price) || 0,
      hours: Number(entry.hours) || 0,
      role: (entry.role as ComparisonRole) || "sent",
      peerName: entry.peerName,
      peerHours: entry.peerHours,
      peerBand: isHoursBandId(entry.peerBand) ? entry.peerBand : undefined,
      myRate: typeof entry.myRate === "number" && entry.myRate > 0 ? entry.myRate : undefined,
      shareId: entry.shareId,
      seenAt: typeof entry.seenAt === "number" ? entry.seenAt : undefined,
      timestamp: Number(entry.timestamp) || Date.now(),
      note: entry.note,
    } satisfies ComparisonEntry;
  });
  if (mutated && typeof window !== "undefined") {
    window.localStorage.setItem(COMPARISON_LOG_KEY, JSON.stringify(next));
  }
  return next;
}

export function getComparisonLog(): ComparisonEntry[] {
  if (typeof window === "undefined") return [];
  const parsed = safeParse<Partial<ComparisonEntry>[]>(window.localStorage.getItem(COMPARISON_LOG_KEY)) ?? [];
  return normalizeComparisons(parsed);
}

export function addComparisonEntry(
  entry: Omit<ComparisonEntry, "id" | "timestamp"> & { id?: string; timestamp?: number }
): ComparisonEntry {
  const full: ComparisonEntry = {
    ...entry,
    id: entry.id || newId(),
    timestamp: entry.timestamp ?? Date.now(),
  };
  if (typeof window === "undefined") return full;
  const log = getComparisonLog();
  log.push(full);
  window.localStorage.setItem(COMPARISON_LOG_KEY, JSON.stringify(log));
  notifyClientStore();
  return full;
}

export function updateComparisonEntry(
  id: string,
  patch: Partial<
    Pick<ComparisonEntry, "price" | "hours" | "note" | "role" | "peerHours" | "peerBand" | "myRate" | "shareId" | "seenAt">
  >
): ComparisonEntry | null {
  if (typeof window === "undefined") return null;
  const log = getComparisonLog();
  const index = log.findIndex((entry) => entry.id === id);
  if (index < 0) return null;
  log[index] = { ...log[index], ...patch };
  window.localStorage.setItem(COMPARISON_LOG_KEY, JSON.stringify(log));
  notifyClientStore();
  return log[index];
}

/** Apply a friend reaction onto a Sent share (local-only; never needs a server). */
export function applyShareReaction(
  shareId: string,
  reactionHours?: number,
  peerBand?: HoursBandId
): ComparisonEntry | null {
  if (typeof window === "undefined" || !shareId) return null;
  const log = getComparisonLog();
  const index = log.findIndex((entry) => entry.role === "sent" && entry.shareId === shareId);
  if (index < 0) return null;
  log[index] = {
    ...log[index],
    seenAt: Date.now(),
    peerHours:
      typeof reactionHours === "number" && reactionHours > 0 ? reactionHours : log[index].peerHours,
    peerBand: isHoursBandId(peerBand) ? peerBand : log[index].peerBand,
  };
  window.localStorage.setItem(COMPARISON_LOG_KEY, JSON.stringify(log));
  notifyClientStore();
  return log[index];
}

export function deleteComparisonEntry(id: string): boolean {
  if (typeof window === "undefined") return false;
  const log = getComparisonLog();
  const next = log.filter((entry) => entry.id !== id);
  if (next.length === log.length) return false;
  window.localStorage.setItem(COMPARISON_LOG_KEY, JSON.stringify(next));
  notifyClientStore();
  return true;
}

export function hasSeenWelcome(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(WELCOME_SEEN_KEY) === "1";
}

export function markWelcomeSeen() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(WELCOME_SEEN_KEY, "1");
  notifyClientStore();
}

export function clearWelcomeSeen() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(WELCOME_SEEN_KEY);
  notifyClientStore();
}

/**
 * Sends the user back through onboarding without wiping history/comparisons.
 * Clears wage/units, name, personalization, and welcome flag.
 */
export function clearLegacySharePrivacy() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LEGACY_SHARE_PRIVACY_KEY);
  notifyClientStore();
}

export function getDraftPrice(): string {
  return readDraftPrice();
}

export function setDraftPrice(raw: string): string {
  const next = writeDraftPrice(raw);
  notifyClientStore();
  return next;
}

export function clearDraftPrice() {
  removeDraftPrice();
  notifyClientStore();
}

export function resetOnboarding() {
  if (typeof window === "undefined") return;
  [UNITS_KEY, NAME_KEY, PERSONALIZATION_KEY, WELCOME_SEEN_KEY, LEGACY_SHARE_PRIVACY_KEY].forEach(
    (key) => window.localStorage.removeItem(key)
  );
  removeDraftPrice();
  notifyClientStore();
}

/** Wipes every locally stored key. Used by the settings "reset" action. */
export function clearAllData() {
  if (typeof window === "undefined") return;
  // Sweep every realcost: key (units, log, name, personalization, comparisons,
  // welcome, A2HS, theme, motion, analytics queue, reaction honesty) so a reset
  // is a real clean slate and no key can be left behind by a future addition.
  Object.keys(window.localStorage)
    .filter((key) => key.startsWith("realcost:"))
    .forEach((key) => window.localStorage.removeItem(key));
  removeDraftPrice();
  notifyClientStore();
}
