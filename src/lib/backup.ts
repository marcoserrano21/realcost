import { DEFAULT_UNITS, type Units } from "./calc";
import { clearDraftPrice } from "./draftPrice";
import { applyAllPreferences, type MotionPreference, type ThemePreference } from "./preferences";
import { isHoursBandId } from "./sharing";
import {
  DEFAULT_PERSONALIZATION,
  STORAGE_KEYS,
  notifyClientStore,
  type Choice,
  type ComparisonEntry,
  type ComparisonRole,
  type LogEntry,
  type Personalization,
  type PurchaseCategory,
  type SpendingFocus,
} from "./storage";

export const BACKUP_SCHEMA = "realcost-backup";
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const MAX_LOG_ENTRIES = 10_000;

const THEME_KEY = "realcost:theme";
const MOTION_KEY = "realcost:motion";
const LEGACY_SHARE_PRIVACY_KEY = "realcost:share_privacy";

const MAX_WAGE = 1_000_000;
const MAX_SHIFT_HOURS = 24;
const MAX_MONEY = 999_999_999;
const MAX_LABEL_LENGTH = 60;
const MAX_NAME_LENGTH = 120;
const MAX_STRING_LENGTH = 500;

const VALID_SPENDING_FOCUSES: readonly SpendingFocus[] = [
  "shopping",
  "eating_out",
  "subscriptions",
  "big_purchases",
  "impulse",
  "unsure",
];

const VALID_CATEGORIES: readonly PurchaseCategory[] = [
  "shopping",
  "food",
  "subscriptions",
  "entertainment",
  "travel",
  "tech",
  "others",
];

const VALID_CHOICES: readonly Choice[] = ["bought", "skipped", "thinking"];
const VALID_ROLES: readonly ComparisonRole[] = ["sent", "received"];
const VALID_THEMES: readonly ThemePreference[] = ["system", "light", "dark"];
const VALID_MOTIONS: readonly MotionPreference[] = ["system", "full", "reduced"];

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export type BackupStorageLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

export type RealCostBackupData = {
  units: Units | null;
  name: string;
  personalization: Personalization | null;
  log: LogEntry[];
  comparisons: ComparisonEntry[];
  welcomeSeen: boolean;
  theme: ThemePreference;
  motion: MotionPreference;
};

export type RealCostBackup = {
  app: typeof BACKUP_SCHEMA;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: RealCostBackupData;
};

export type BackupSummary = {
  hasRate: boolean;
  decisionCount: number;
  comparisonCount: number;
};

export type BackupParseResult =
  | { ok: true; backup: RealCostBackup; summary: BackupSummary }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > 8 || typeof value !== "object" || value === null) return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKey(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    const child = (value as Record<string, unknown>)[key];
    if (hasForbiddenKey(child, depth + 1)) return true;
  }
  return false;
}

function safeJsonParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function resolveStore(store?: BackupStorageLike): BackupStorageLike | null {
  if (store) return store;
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function fallbackId(prefix: string, index: number): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now().toString(36)}_${index}`;
}

function validateUnits(value: unknown): { ok: true; units: Units | null } | { ok: false; error: string } {
  if (value === null || value === undefined) return { ok: true, units: null };
  if (!isPlainObject(value)) {
    return { ok: false, error: "Saved rate settings in this backup are invalid." };
  }
  const hourlyWage = value.hourlyWage;
  const shiftHours = value.shiftHours;
  const dinnerCost = value.dinnerCost;
  const dinnerLabel = value.dinnerLabel;

  if (typeof hourlyWage !== "number" || !Number.isFinite(hourlyWage) || hourlyWage <= 0 || hourlyWage > MAX_WAGE) {
    return { ok: false, error: "Hourly rate in this backup must be a positive number." };
  }
  if (typeof shiftHours !== "number" || !Number.isFinite(shiftHours) || shiftHours <= 0 || shiftHours > MAX_SHIFT_HOURS) {
    return { ok: false, error: "Shift hours in this backup must be between 0 and 24." };
  }
  if (typeof dinnerCost !== "number" || !Number.isFinite(dinnerCost) || dinnerCost < 0 || dinnerCost > MAX_MONEY) {
    return { ok: false, error: "Reference spend amount in this backup is invalid." };
  }
  if (dinnerLabel !== undefined && typeof dinnerLabel !== "string") {
    return { ok: false, error: "Reference spend label in this backup is invalid." };
  }

  const trimmedLabel = typeof dinnerLabel === "string" ? dinnerLabel.trim().slice(0, MAX_LABEL_LENGTH) : "";
  return {
    ok: true,
    units: {
      hourlyWage,
      shiftHours,
      dinnerCost,
      dinnerLabel: trimmedLabel || DEFAULT_UNITS.dinnerLabel,
    },
  };
}

function validatePersonalization(
  value: unknown
): { ok: true; personalization: Personalization | null } | { ok: false; error: string } {
  if (value === null || value === undefined) return { ok: true, personalization: null };
  if (!isPlainObject(value)) {
    return { ok: false, error: "Personalization settings in this backup are invalid." };
  }
  const focus = value.spendingFocus;
  if (!VALID_SPENDING_FOCUSES.includes(focus as SpendingFocus)) {
    return { ok: false, error: "Personalization focus in this backup is not recognized." };
  }
  return { ok: true, personalization: { spendingFocus: focus as SpendingFocus } };
}

function validateLog(value: unknown): { ok: true; log: LogEntry[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, log: [] };
  if (!Array.isArray(value) || value.length > MAX_LOG_ENTRIES) {
    return { ok: false, error: "Decision history in this backup is invalid or too large." };
  }
  const next: LogEntry[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!isPlainObject(raw)) {
      return { ok: false, error: "A decision history entry in this backup is invalid." };
    }
    const { id, price, hours, choice, timestamp, category, categoryLabel } = raw;
    if (id !== undefined && (typeof id !== "string" || id.length > MAX_STRING_LENGTH)) {
      return { ok: false, error: "A decision entry ID in this backup is invalid." };
    }
    if (typeof price !== "number" || !Number.isFinite(price) || price < 0 || price > MAX_MONEY) {
      return { ok: false, error: "A decision entry price in this backup is invalid." };
    }
    if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0) {
      return { ok: false, error: "A decision entry hours value in this backup is invalid." };
    }
    if (!VALID_CHOICES.includes(choice as Choice)) {
      return { ok: false, error: "A decision entry choice in this backup is not recognized." };
    }
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
      return { ok: false, error: "A decision entry timestamp in this backup is invalid." };
    }
    if (category !== undefined && !VALID_CATEGORIES.includes(category as PurchaseCategory)) {
      return { ok: false, error: "A legacy decision category in this backup is not recognized." };
    }
    if (categoryLabel !== undefined && (typeof categoryLabel !== "string" || categoryLabel.length > MAX_LABEL_LENGTH)) {
      return { ok: false, error: "A legacy decision category label in this backup is invalid." };
    }

    const entry: LogEntry = {
      id: typeof id === "string" && id.trim() ? id : fallbackId("rc_log", i),
      price,
      hours,
      choice: choice as Choice,
      timestamp,
    };
    if (category !== undefined) entry.category = category as PurchaseCategory;
    if (categoryLabel !== undefined) entry.categoryLabel = categoryLabel;
    next.push(entry);
  }
  return { ok: true, log: next };
}

function validateComparisons(
  value: unknown
): { ok: true; comparisons: ComparisonEntry[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, comparisons: [] };
  if (!Array.isArray(value) || value.length > MAX_LOG_ENTRIES) {
    return { ok: false, error: "Comparison history in this backup is invalid or too large." };
  }
  const next: ComparisonEntry[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!isPlainObject(raw)) {
      return { ok: false, error: "A comparison entry in this backup is invalid." };
    }
    const {
      id,
      price,
      hours,
      role,
      peerName,
      peerHours,
      peerBand,
      myRate,
      shareId,
      seenAt,
      timestamp,
      note,
    } = raw;

    if (id !== undefined && (typeof id !== "string" || id.length > MAX_STRING_LENGTH)) {
      return { ok: false, error: "A comparison entry ID in this backup is invalid." };
    }
    if (typeof price !== "number" || !Number.isFinite(price) || price < 0 || price > MAX_MONEY) {
      return { ok: false, error: "A comparison entry price in this backup is invalid." };
    }
    if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0) {
      return { ok: false, error: "A comparison entry hours value in this backup is invalid." };
    }
    if (!VALID_ROLES.includes(role as ComparisonRole)) {
      return { ok: false, error: "A comparison entry role in this backup is not recognized." };
    }
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
      return { ok: false, error: "A comparison entry timestamp in this backup is invalid." };
    }
    if (peerName !== undefined && (typeof peerName !== "string" || peerName.length > MAX_NAME_LENGTH)) {
      return { ok: false, error: "A comparison peer name in this backup is invalid." };
    }
    if (peerHours !== undefined && (typeof peerHours !== "number" || !Number.isFinite(peerHours) || peerHours < 0)) {
      return { ok: false, error: "A comparison peer hours value in this backup is invalid." };
    }
    if (peerBand !== undefined && (typeof peerBand !== "string" || !isHoursBandId(peerBand))) {
      return { ok: false, error: "A comparison hours range in this backup is not recognized." };
    }
    if (myRate !== undefined && (typeof myRate !== "number" || !Number.isFinite(myRate) || myRate <= 0 || myRate > MAX_WAGE)) {
      return { ok: false, error: "A comparison rate in this backup is invalid." };
    }
    if (shareId !== undefined && (typeof shareId !== "string" || shareId.length > MAX_STRING_LENGTH)) {
      return { ok: false, error: "A comparison share ID in this backup is invalid." };
    }
    if (seenAt !== undefined && (typeof seenAt !== "number" || !Number.isFinite(seenAt))) {
      return { ok: false, error: "A comparison timestamp in this backup is invalid." };
    }
    if (note !== undefined && (typeof note !== "string" || note.length > MAX_STRING_LENGTH)) {
      return { ok: false, error: "A comparison note in this backup is invalid." };
    }

    const entry: ComparisonEntry = {
      id: typeof id === "string" && id.trim() ? id : fallbackId("rc_cmp", i),
      price,
      hours,
      role: role as ComparisonRole,
      timestamp,
    };
    if (peerName !== undefined) entry.peerName = peerName;
    if (peerHours !== undefined) entry.peerHours = peerHours;
    if (peerBand !== undefined) entry.peerBand = peerBand;
    if (myRate !== undefined) entry.myRate = myRate;
    if (shareId !== undefined) entry.shareId = shareId;
    if (seenAt !== undefined) entry.seenAt = seenAt;
    if (note !== undefined) entry.note = note;
    next.push(entry);
  }
  return { ok: true, comparisons: next };
}

export function buildBackup(store?: BackupStorageLike, now = new Date()): RealCostBackup {
  const target = resolveStore(store);

  const rawUnits = safeJsonParse(target?.getItem(STORAGE_KEYS.units) ?? null);
  const units = isPlainObject(rawUnits) && typeof rawUnits.hourlyWage === "number" && rawUnits.hourlyWage > 0
    ? ({ ...DEFAULT_UNITS, ...rawUnits } as Units)
    : null;

  const rawName = target?.getItem(STORAGE_KEYS.name) ?? "";
  const name = rawName.slice(0, MAX_NAME_LENGTH);

  const rawPersonalization = safeJsonParse(target?.getItem(STORAGE_KEYS.personalization) ?? null);
  const personalization: Personalization | null = isPlainObject(rawPersonalization)
    ? {
        spendingFocus: VALID_SPENDING_FOCUSES.includes(rawPersonalization.spendingFocus as SpendingFocus)
          ? (rawPersonalization.spendingFocus as SpendingFocus)
          : DEFAULT_PERSONALIZATION.spendingFocus,
      }
    : null;

  const rawLog = safeJsonParse(target?.getItem(STORAGE_KEYS.log) ?? null);
  const log = Array.isArray(rawLog) ? (rawLog as LogEntry[]) : [];

  const rawComparisons = safeJsonParse(target?.getItem(STORAGE_KEYS.comparisons) ?? null);
  const comparisons = Array.isArray(rawComparisons) ? (rawComparisons as ComparisonEntry[]) : [];

  const welcomeSeen = target?.getItem(STORAGE_KEYS.welcome) === "1";

  const rawTheme = target?.getItem(THEME_KEY);
  const theme: ThemePreference = VALID_THEMES.includes(rawTheme as ThemePreference)
    ? (rawTheme as ThemePreference)
    : "system";

  const rawMotion = target?.getItem(MOTION_KEY);
  const motion: MotionPreference = VALID_MOTIONS.includes(rawMotion as MotionPreference)
    ? (rawMotion as MotionPreference)
    : "system";

  return {
    app: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data: {
      units,
      name,
      personalization,
      log,
      comparisons,
      welcomeSeen,
      theme,
      motion,
    },
  };
}

export function serializeBackup(backup: RealCostBackup): string {
  return JSON.stringify(backup, null, 2);
}

export function backupFilename(now = new Date()): string {
  const isoDate = now.toISOString().slice(0, 10);
  return `realcost-backup-${isoDate}.json`;
}

export function parseAndValidateBackup(raw: string): BackupParseResult {
  if (!raw || !raw.trim()) {
    return { ok: false, error: "That file is empty." };
  }
  const byteLength = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(raw).length : raw.length;
  if (byteLength > MAX_BACKUP_BYTES) {
    return { ok: false, error: "That file is too large. Backups must be under 5 MB." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }

  if (!isPlainObject(parsed) || hasForbiddenKey(parsed)) {
    return { ok: false, error: "That file does not look like a RealCost backup." };
  }
  if (parsed.app !== BACKUP_SCHEMA) {
    return { ok: false, error: "That file is not a RealCost backup." };
  }
  if (parsed.version !== BACKUP_VERSION) {
    return { ok: false, error: "This backup version is not supported." };
  }
  if (!isPlainObject(parsed.data)) {
    return { ok: false, error: "This backup is missing its data section." };
  }

  const data = parsed.data;
  const unitsResult = validateUnits(data.units);
  if (!unitsResult.ok) return unitsResult;

  if (data.name !== undefined && typeof data.name !== "string") {
    return { ok: false, error: "The name field in this backup is invalid." };
  }
  const name = typeof data.name === "string" ? data.name.slice(0, MAX_NAME_LENGTH) : "";

  const personalizationResult = validatePersonalization(data.personalization);
  if (!personalizationResult.ok) return personalizationResult;

  const logResult = validateLog(data.log);
  if (!logResult.ok) return logResult;

  const comparisonsResult = validateComparisons(data.comparisons);
  if (!comparisonsResult.ok) return comparisonsResult;

  if (data.welcomeSeen !== undefined && typeof data.welcomeSeen !== "boolean") {
    return { ok: false, error: "The onboarding flag in this backup is invalid." };
  }
  const welcomeSeen = data.welcomeSeen ?? false;

  if (data.theme !== undefined && !VALID_THEMES.includes(data.theme as ThemePreference)) {
    return { ok: false, error: "The theme preference in this backup is not recognized." };
  }
  const theme: ThemePreference = (data.theme as ThemePreference | undefined) ?? "system";

  if (data.motion !== undefined && !VALID_MOTIONS.includes(data.motion as MotionPreference)) {
    return { ok: false, error: "The motion preference in this backup is not recognized." };
  }
  const motion: MotionPreference = (data.motion as MotionPreference | undefined) ?? "system";

  const exportedAt =
    typeof parsed.exportedAt === "string" && parsed.exportedAt.length <= MAX_LABEL_LENGTH
      ? parsed.exportedAt
      : new Date().toISOString();

  const backup: RealCostBackup = {
    app: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    exportedAt,
    data: {
      units: unitsResult.units,
      name,
      personalization: personalizationResult.personalization,
      log: logResult.log,
      comparisons: comparisonsResult.comparisons,
      welcomeSeen,
      theme,
      motion,
    },
  };

  return {
    ok: true,
    backup,
    summary: {
      hasRate: backup.data.units !== null,
      decisionCount: backup.data.log.length,
      comparisonCount: backup.data.comparisons.length,
    },
  };
}

export function restoreBackup(backup: RealCostBackup, store?: BackupStorageLike): void {
  const target = resolveStore(store);
  if (!target) return;

  const { units, name, personalization, log, comparisons, welcomeSeen, theme, motion } = backup.data;

  if (units) {
    target.setItem(STORAGE_KEYS.units, JSON.stringify(units));
  } else {
    target.removeItem(STORAGE_KEYS.units);
  }

  if (name) {
    target.setItem(STORAGE_KEYS.name, name);
  } else {
    target.removeItem(STORAGE_KEYS.name);
  }

  if (personalization) {
    target.setItem(STORAGE_KEYS.personalization, JSON.stringify(personalization));
  } else {
    target.removeItem(STORAGE_KEYS.personalization);
  }

  target.setItem(STORAGE_KEYS.log, JSON.stringify(log));
  target.setItem(STORAGE_KEYS.comparisons, JSON.stringify(comparisons));

  if (welcomeSeen) {
    target.setItem(STORAGE_KEYS.welcome, "1");
  } else {
    target.removeItem(STORAGE_KEYS.welcome);
  }

  target.setItem(THEME_KEY, theme);
  target.setItem(MOTION_KEY, motion);
  target.removeItem(LEGACY_SHARE_PRIVACY_KEY);

  if (!store && typeof window !== "undefined") {
    clearDraftPrice();
    applyAllPreferences();
    notifyClientStore();
    window.dispatchEvent(new Event("realcost:units-updated"));
    window.dispatchEvent(new Event("realcost:preferences-updated"));
  }
}
