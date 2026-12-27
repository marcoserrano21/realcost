import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import test from "node:test";

// Resolve extensionless relative imports (e.g. "./calc") used by Next.js/TS sources.
const resolveHook = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !specifier.endsWith(".ts")) {
      return nextResolve(specifier + ".ts", context);
    }
    throw err;
  }
}
`;
register("data:text/javascript," + encodeURIComponent(resolveHook));

const storage = await import("../lib/storage.ts");
const copy = await import("../lib/copy.ts");
const calc = await import("../lib/calc.ts");
const { getLegacyCategoryDisplay } = await import("../lib/personalizationOptions.ts");

function installMockWindow(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  const localStorage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  };
  const sessionData = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => sessionData.get(key) ?? null,
    setItem: (key: string, value: string) => {
      sessionData.set(key, value);
    },
    removeItem: (key: string) => {
      sessionData.delete(key);
    },
  };
  const mockWindow = {
    localStorage,
    sessionStorage,
    dispatchEvent: () => true,
  };
  Object.defineProperty(globalThis, "window", {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  return { data, localStorage };
}

function readSource(relativePath: string): string {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

test("old personalization fixture with legacy tone parses cleanly without deleting key", () => {
  for (const legacyTone of ["gentle", "direct", "hype", "curious", "deadpan"]) {
    const raw = JSON.stringify({ spendingFocus: "shopping", tone: legacyTone });
    const { data } = installMockWindow({
      [storage.STORAGE_KEYS.personalization]: raw,
    });

    const parsed = storage.getPersonalization();
    assert.deepEqual(parsed, { spendingFocus: "shopping" });
    assert.equal("tone" in parsed, false);
    // Stored key is preserved untouched on read (no deletion or rewrite).
    assert.equal(data.get(storage.STORAGE_KEYS.personalization), raw);
  }

  // Invalid legacy spendingFocus falls back safely while keeping the key intact.
  const invalidRaw = JSON.stringify({ spendingFocus: "unknown_value", tone: "deadpan" });
  const { data } = installMockWindow({
    [storage.STORAGE_KEYS.personalization]: invalidRaw,
  });
  assert.deepEqual(storage.getPersonalization(), { spendingFocus: "unsure" });
  assert.equal(data.get(storage.STORAGE_KEYS.personalization), invalidRaw);

  // Writing personalization saves without tone.
  storage.setPersonalization({ spendingFocus: "eating_out" });
  const savedRaw = data.get(storage.STORAGE_KEYS.personalization);
  assert.ok(savedRaw);
  const savedJson = JSON.parse(savedRaw) as Record<string, unknown>;
  assert.deepEqual(savedJson, { spendingFocus: "eating_out" });
  assert.equal("tone" in savedJson, false);
  assert.deepEqual(storage.getPersonalization(), { spendingFocus: "eating_out" });
});

test("old LogEntry fixture with categoryLabel loads, displays, and survives choice updates", () => {
  const now = Date.now();
  const legacyEntries = [
    {
      id: "old-1",
      price: 180,
      hours: 6,
      choice: "thinking",
      timestamp: now - 3000,
      category: "others",
      categoryLabel: "Concert tickets",
    },
    {
      id: "old-2",
      price: 45,
      hours: 1.5,
      choice: "bought",
      timestamp: now - 2000,
      category: "food",
      categoryLabel: "Food & drinks",
    },
    {
      id: "old-3",
      price: 300,
      hours: 10,
      choice: "skipped",
      timestamp: now - 1000,
      category: "tech",
    },
  ];
  installMockWindow({
    [storage.STORAGE_KEYS.log]: JSON.stringify(legacyEntries),
  });

  const loaded = storage.getLog();
  assert.equal(loaded.length, 3);
  assert.equal(loaded[0].categoryLabel, "Concert tickets");
  assert.equal(getLegacyCategoryDisplay(loaded[0]), "Concert tickets");
  assert.equal(getLegacyCategoryDisplay(loaded[1]), "Food & drinks");
  assert.equal(getLegacyCategoryDisplay(loaded[2]), "Tech");
  assert.equal(getLegacyCategoryDisplay({}), null);

  // Updating decision choice preserves legacy categoryLabel.
  const updated = storage.updateLogChoice("old-1", "skipped");
  assert.ok(updated);
  assert.equal(updated.choice, "skipped");
  assert.equal(updated.category, "others");
  assert.equal(updated.categoryLabel, "Concert tickets");
  const reloaded = storage.getLog();
  assert.equal(reloaded.find((e) => e.id === "old-1")?.categoryLabel, "Concert tickets");
});

test("new log entry writes no category or categoryLabel while preserving legacy entries", () => {
  const now = Date.now();
  const legacy = {
    id: "legacy-1",
    price: 120,
    hours: 4,
    choice: "bought",
    timestamp: now - 5000,
    category: "shopping",
    categoryLabel: "Shopping",
  };
  const { data } = installMockWindow({
    [storage.STORAGE_KEYS.log]: JSON.stringify([legacy]),
  });

  const extraInput = {
    price: 75,
    hours: 2.5,
    choice: "skipped",
    timestamp: now,
    category: "food",
    categoryLabel: "Should not persist",
  } as Parameters<typeof storage.addLogEntry>[0];

  const created = storage.addLogEntry(extraInput);
  assert.equal("category" in created, false);
  assert.equal("categoryLabel" in created, false);

  const rawLog = data.get(storage.STORAGE_KEYS.log);
  assert.ok(rawLog);
  const stored = JSON.parse(rawLog) as Record<string, unknown>[];
  assert.equal(stored.length, 2);
  assert.equal(stored[0].categoryLabel, "Shopping");
  assert.equal("category" in stored[1], false);
  assert.equal("categoryLabel" in stored[1], false);
});

test("decision flow works without category and uses frozen gentle voice", () => {
  const now = Date.now();
  installMockWindow();

  const units = { hourlyWage: 25, shiftHours: 8, dinnerCost: 25 };
  const result = calc.computeRealCost(150, units);
  assert.equal(result.hours, 6);

  const entry = storage.addLogEntry({
    price: 150,
    hours: result.hours,
    choice: "skipped",
    timestamp: now,
  });
  assert.equal("category" in entry, false);
  assert.equal("categoryLabel" in entry, false);

  const summary = storage.getWeekSummary(now);
  assert.equal(summary.considered, 1);
  assert.equal(summary.skippedCount, 1);
  assert.equal(summary.skippedHours, 6);

  assert.deepEqual(copy.getDecisionCopy("bought", 6, 150, 6), {
    title: "You bought it. That's okay.",
    body: "$150 was 6h of your work. Enjoy it without the guilt trip.",
    primaryLabel: "Got it",
  });
  assert.deepEqual(copy.getDecisionCopy("thinking", 6, 150, 6), {
    title: "Good. Sit with it a little longer.",
    body: "Some decisions deserve a beat. Come back to this $150 whenever you're ready.",
    primaryLabel: "Okay",
  });
  assert.deepEqual(copy.getDecisionCopy("skipped", 6, 150, 6), {
    title: "Nice pause.",
    body: "That's 6h back in your pocket. You've paused 6h this week.",
    primaryLabel: "Keep going",
  });

  assert.equal(
    copy.getCompareIntroCopy(),
    "No pressure. See what it means for your time, then decide."
  );
  assert.equal(copy.getCompareRevealCopy(), "Money doesn't cost everyone the same.");
  assert.equal(
    copy.getFeedEmptyCopy(),
    "Nothing shared yet. Send a price from Home and watch for replies here."
  );
  assert.equal(
    copy.getHistoryEmptyCopy(),
    "Nothing logged yet. Your decisions will show up here once you start."
  );
});

test("source guards confirm deleted components, category_selected, and odometer are gone", () => {
  const files = [
    "../app/page.tsx",
    "../app/history/page.tsx",
    "../app/settings/page.tsx",
    "../components/ResultCard.tsx",
    "../app/c/CompareClient.tsx",
    "../components/OnboardingCostPreview.tsx",
  ];
  const banned = [
    "CategoryPicker",
    "CompactSelect",
    "PersonalizationFields",
    "HoursOdometer",
    "DigitReels",
    "copyMatrix",
    "category_selected",
  ];

  for (const file of files) {
    const src = readSource(file);
    for (const token of banned) {
      assert.equal(src.includes(token), false, `${file} should not reference ${token}`);
    }
  }

  // aria-live="polite" on all three hours displays
  for (const file of [
    "../components/ResultCard.tsx",
    "../app/c/CompareClient.tsx",
    "../components/OnboardingCostPreview.tsx",
  ]) {
    const src = readSource(file);
    assert.match(src, /aria-live="polite"/, `${file} must have aria-live="polite"`);
  }

  // OnboardingCostPreview renders final value directly with no intermediate start values
  const previewSrc = readSource("../components/OnboardingCostPreview.tsx");
  assert.doesNotMatch(previewSrc, /MONEY_START|HOURS_START|setTimeout|useEffect/);
  assert.match(previewSrc, /PREVIEW_PRICE\s*=\s*120/);
  assert.match(previewSrc, /PREVIEW_HOURS\s*=\s*8/);

  // Reduced-motion stylesheet turns off hours-value animation immediately
  const reduceMotionCss = readSource("../app/styles/reduce-motion.css");
  assert.match(reduceMotionCss, /html\[data-reduce-motion="true"\]\s+\.hours-value/);
});
