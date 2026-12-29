import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { describe, test } from "node:test";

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

const backup = await import("../lib/backup.ts");
const { STORAGE_KEYS } = await import("../lib/storage.ts");

const ROOT = process.cwd();

function read(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), "utf8");
}

function createMemoryStore(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

function stripCommentsAndForcedColors(css: string): string {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let result = "";
  let i = 0;
  const marker = "@media (forced-colors: active)";
  while (i < noComments.length) {
    const start = noComments.indexOf(marker, i);
    if (start === -1) {
      result += noComments.slice(i);
      break;
    }
    result += noComments.slice(i, start);
    const openBrace = noComments.indexOf("{", start);
    if (openBrace === -1) break;
    let depth = 1;
    let j = openBrace + 1;
    while (j < noComments.length && depth > 0) {
      if (noComments[j] === "{") depth++;
      else if (noComments[j] === "}") depth--;
      j++;
    }
    i = j;
  }
  return result;
}

function extractCssRules(css: string): Array<{ selector: string; body: string }> {
  const cleaned = stripCommentsAndForcedColors(css);
  const rules: Array<{ selector: string; body: string }> = [];
  const regex = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    const selector = match[1].trim();
    const body = match[2].trim();
    if (!selector || selector.startsWith("@")) continue;
    rules.push({ selector, body });
  }
  return rules;
}

describe("brand logo mark, icons, and manifest", () => {
  test("all icon routes, SVG mark, and existing favicon exist", () => {
    for (const rel of [
      "src/lib/brandMark.tsx",
      "src/app/icon.tsx",
      "src/app/apple-icon.tsx",
      "src/app/icon-192/route.tsx",
      "src/app/icon-maskable/route.tsx",
      "src/app/icon.svg",
      "src/app/favicon.ico",
      "src/app/manifest.ts",
    ]) {
      assert.ok(existsSync(path.join(ROOT, rel)), `Expected ${rel} to exist`);
    }
  });

  test("logo mark uses geometric SVG shapes with brand palette and no letters", () => {
    const mark = read("src/lib/brandMark.tsx");
    const svg = read("src/app/icon.svg");
    const icon = read("src/app/icon.tsx");
    const apple = read("src/app/apple-icon.tsx");
    const maskable = read("src/app/icon-maskable/route.tsx");

    for (const [label, src] of [
      ["brandMark.tsx", mark],
      ["icon.svg", svg],
    ] as const) {
      assert.match(src, /<circle/, `${label} should use <circle>`);
      assert.match(src, /<line/, `${label} should use <line>`);
      assert.match(src, /<path/, `${label} should use <path>`);
      assert.match(src, /#d4b483/i, `${label} should use gold #d4b483`);
      assert.match(src, /#7aa2ff/i, `${label} should use blue accent #7aa2ff`);
      assert.match(src, /#07070b/i, `${label} should use dark #07070b`);
      assert.doesNotMatch(src, /<text\b/i, `${label} must not contain SVG <text>`);
      assert.doesNotMatch(src, /<linearGradient/i, `${label} avoids SVG gradients for Satori compatibility`);
    }

    assert.match(icon, /BrandMarkSvg/);
    assert.match(icon, /width:\s*512,\s*height:\s*512/);
    assert.doesNotMatch(icon, />\s*R\s*</);
    assert.match(apple, /BrandMarkSvg/);
    assert.match(apple, /width:\s*180,\s*height:\s*180/);
    assert.match(maskable, /BrandMarkSvg size=\{352\}/);
  });

  test("manifest defines PWA metadata and icon purposes without fake screenshots", () => {
    const manifest = read("src/app/manifest.ts");
    for (const field of [
      'id: "/"',
      'scope: "/"',
      'lang: "en"',
      'dir: "ltr"',
      "categories:",
      'background_color: "#07070b"',
      'theme_color: "#07070b"',
      'sizes: "192x192"',
      'sizes: "512x512"',
      'purpose: "any"',
      'purpose: "maskable"',
      'src: "/icon-192"',
      'src: "/icon"',
      'src: "/icon-maskable"',
    ]) {
      assert.ok(manifest.includes(field), `manifest.ts should include ${field}`);
    }
    assert.doesNotMatch(manifest, /screenshots:/);
  });
});

describe("not-found, error, and loading screens", () => {
  test("not-found.tsx is branded, accessible, and links home", () => {
    const src = read("src/app/not-found.tsx");
    assert.match(src, /Oops, that page does not exist/);
    assert.match(src, /id="main-content"/);
    assert.match(src, /href="\/"/);
    assert.match(src, /BrandMarkSvg/);
  });

  test("error.tsx is a client component with retry and home actions", () => {
    const src = read("src/app/error.tsx");
    assert.match(src, /^"use client";/);
    assert.match(src, /id="main-content"/);
    assert.match(src, /role="alert"/);
    assert.match(src, /retry/);
    assert.match(src, /href="\/"/);
  });

  test("loading.tsx exposes aria-busy skeleton and reduced-motion rules", () => {
    const loading = read("src/app/loading.tsx");
    const loadingCss = read("src/app/styles/loading.css");
    assert.match(loading, /aria-busy="true"/);
    assert.match(loading, /role="status"/);
    assert.match(loadingCss, /html\[data-reduce-motion="true"\] \.skeleton-block[\s\S]*animation:\s*none !important/);
    assert.match(loadingCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.skeleton-block[\s\S]*animation:\s*none !important/);
  });
});

describe("data export/backup and import/restore", () => {
  test("buildBackup -> serialize -> parseAndValidate -> restore round-trips all local keys", () => {
    const source = createMemoryStore({
      [STORAGE_KEYS.units]: JSON.stringify({
        hourlyWage: 32.5,
        shiftHours: 7.5,
        dinnerCost: 28,
        dinnerLabel: "takeout",
      }),
      [STORAGE_KEYS.name]: "Maya",
      [STORAGE_KEYS.personalization]: JSON.stringify({ spendingFocus: "impulse" }),
      [STORAGE_KEYS.log]: JSON.stringify([
        { id: "l1", price: 65, hours: 2, choice: "skipped", timestamp: 1700000000000 },
      ]),
      [STORAGE_KEYS.comparisons]: JSON.stringify([
        { id: "c1", price: 120, hours: 3.7, role: "sent", shareId: "abc123", timestamp: 1700000001000 },
      ]),
      [STORAGE_KEYS.welcome]: "1",
      "realcost:theme": "light",
      "realcost:motion": "reduced",
    });

    const built = backup.buildBackup(source, new Date("2026-12-29T12:00:00.000Z"));
    assert.equal(backup.backupFilename(new Date("2026-12-29T12:00:00.000Z")), "realcost-backup-2026-12-29.json");
    const json = backup.serializeBackup(built);
    const parsed = backup.parseAndValidateBackup(json);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.deepEqual(parsed.summary, {
      hasRate: true,
      decisionCount: 1,
      comparisonCount: 1,
    });

    const dest = createMemoryStore({ "realcost:share_privacy": "legacy" });
    backup.restoreBackup(parsed.backup, dest);

    assert.deepEqual(JSON.parse(dest.getItem(STORAGE_KEYS.units) ?? "null"), {
      hourlyWage: 32.5,
      shiftHours: 7.5,
      dinnerCost: 28,
      dinnerLabel: "takeout",
    });
    assert.equal(dest.getItem(STORAGE_KEYS.name), "Maya");
    assert.deepEqual(JSON.parse(dest.getItem(STORAGE_KEYS.personalization) ?? "null"), {
      spendingFocus: "impulse",
    });
    assert.equal(JSON.parse(dest.getItem(STORAGE_KEYS.log) ?? "[]").length, 1);
    assert.equal(JSON.parse(dest.getItem(STORAGE_KEYS.comparisons) ?? "[]").length, 1);
    assert.equal(dest.getItem(STORAGE_KEYS.welcome), "1");
    assert.equal(dest.getItem("realcost:theme"), "light");
    assert.equal(dest.getItem("realcost:motion"), "reduced");
    assert.equal(dest.getItem("realcost:share_privacy"), null);
  });

  test("parseAndValidateBackup rejects malformed, invalid, oversized, and unsafe inputs", () => {
    const validBase = () => ({
      app: "realcost-backup",
      version: 1,
      exportedAt: "2026-12-29T00:00:00.000Z",
      data: {
        units: { hourlyWage: 25, shiftHours: 8, dinnerCost: 25, dinnerLabel: "dinner out" },
        name: "",
        personalization: null,
        log: [],
        comparisons: [],
        welcomeSeen: true,
        theme: "dark",
        motion: "system",
      },
    });

    const cases: Array<[string, string]> = [
      ["empty", ""],
      ["bad json", "{not json"],
      ["wrong app", JSON.stringify({ ...validBase(), app: "other" })],
      ["wrong version", JSON.stringify({ ...validBase(), version: 99 })],
      ["missing data", JSON.stringify({ app: "realcost-backup", version: 1 })],
      [
        "negative wage",
        JSON.stringify({
          ...validBase(),
          data: { ...validBase().data, units: { hourlyWage: -5, shiftHours: 8, dinnerCost: 25 } },
        }),
      ],
      [
        "invalid choice",
        JSON.stringify({
          ...validBase(),
          data: {
            ...validBase().data,
            log: [{ price: 10, hours: 1, choice: "maybe", timestamp: 1 }],
          },
        }),
      ],
      [
        "invalid role",
        JSON.stringify({
          ...validBase(),
          data: {
            ...validBase().data,
            comparisons: [{ price: 10, hours: 1, role: "forwarded", timestamp: 1 }],
          },
        }),
      ],
      ["proto key", '{"app":"realcost-backup","version":1,"data":{"__proto__":{"polluted":true}}}'],
      ["constructor key", '{"app":"realcost-backup","version":1,"data":{"constructor":{}}}'],
      ["oversized", "x".repeat(backup.MAX_BACKUP_BYTES + 1)],
    ];

    for (const [label, payload] of cases) {
      const res = backup.parseAndValidateBackup(payload);
      assert.equal(res.ok, false, `Expected ${label} payload to be rejected`);
    }
  });

  test("Settings wires export warning, import confirm, and privacy copy", () => {
    const settings = read("src/app/settings/page.tsx");
    assert.match(settings, /Export backup \(JSON\)/);
    assert.match(settings, /Import backup/);
    assert.match(settings, /Your file stays yours and is never uploaded/);
    assert.match(settings, /hourly rate is included only inside your own backup file/);
    assert.match(settings, /Export your local data\?/);
    assert.match(settings, /Restore this backup\?/);
    assert.match(settings, /parseAndValidateBackup/);
  });
});

describe("legal docs and pages", () => {
  test("privacy/terms markdown and pages are synced for Dec 29, 2026", () => {
    for (const file of [
      "src/content/privacy.md",
      "src/content/terms.md",
      "src/app/legal/privacy/page.tsx",
      "src/app/legal/terms/page.tsx",
    ]) {
      const src = read(file);
      assert.match(src, /December 29, 2026/, `${file} should have Dec 29, 2026 date`);
      assert.match(src, /hello@serranosignal\.com/, `${file} should list hello@serranosignal.com`);
      assert.match(src, /JSON/i, `${file} should mention local JSON backup/export`);
    }

    const privacyPage = read("src/app/legal/privacy/page.tsx");
    assert.match(privacyPage, /Accept/);
    assert.match(privacyPage, /pathnames only/i);
    assert.match(privacyPage, /Wages, exact hours, purchase prices, names, and emails are never sent/i);
    assert.match(privacyPage, /honors browser Do Not Track \(DNT\) and Global Privacy Control \(GPC\)/i);
  });
});

describe("CSS button border stability and flat success button guards", () => {
  const stylesDir = path.join(ROOT, "src/app/styles");
  const cssFiles = readdirSync(stylesDir)
    .filter((file) => file.endsWith(".css"))
    .sort();

  test("no stateful button/chip/focus CSS changes border-width", () => {
    const statefulSelector = /(:active|:focus\b|:focus-visible|\.selected\b|\.chip-selected\b|\.is-active\b|\.choice-chip-active\b)/;

    for (const file of cssFiles) {
      const css = readFileSync(path.join(stylesDir, file), "utf8");
      const rules = extractCssRules(css);
      for (const { selector, body } of rules) {
        if (!statefulSelector.test(selector)) continue;
        assert.doesNotMatch(
          body,
          /\bborder-width\s*:/i,
          `${file} selector "${selector}" must not change border-width`
        );
        assert.doesNotMatch(
          body,
          /(^|;)\s*border\s*:/i,
          `${file} selector "${selector}" must not override border shorthand width`
        );
      }
    }

    const baseCss = read("src/app/styles/base.css");
    assert.match(baseCss, /button:focus-visible[\s\S]*outline:\s*2px solid var\(--focus-inset\)/);
    assert.match(baseCss, /button:focus-visible[\s\S]*outline-offset:\s*-3px/);
  });

  test("success button stays flat with no box-shadow or filter in any state", () => {
    for (const file of cssFiles) {
      const css = readFileSync(path.join(stylesDir, file), "utf8");
      const rules = extractCssRules(css);
      for (const { selector, body } of rules) {
        const isSuccessButton =
          selector.includes("choice-chip-bought") ||
          (/\.[a-z-]*success[a-z-]*\b/i.test(selector) &&
            /(button|btn|action|chip)/i.test(selector));
        if (!isSuccessButton) continue;

        const shadowMatch = body.match(/box-shadow\s*:\s*([^;]+)/i);
        if (shadowMatch) {
          assert.equal(
            shadowMatch[1].trim(),
            "none",
            `${file} selector "${selector}" must keep box-shadow: none`
          );
        }

        const filterMatch = body.match(/(^|;)\s*filter\s*:\s*([^;]+)/i);
        if (filterMatch) {
          assert.equal(
            filterMatch[2].trim(),
            "none",
            `${file} selector "${selector}" must keep filter: none`
          );
        }
      }
    }

    const homeCss = read("src/app/styles/home.css");
    assert.match(homeCss, /\.choice-chip-bought[\s\S]*box-shadow:\s*none/);
    assert.match(homeCss, /\.choice-chip-bought[\s\S]*filter:\s*none/);
  });
});
