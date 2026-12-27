import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { formatHoursSpoken } from "../lib/calc.ts";
import { nextRadioIndex } from "../lib/rovingRadio.ts";

const ROOT = process.cwd();

function read(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), "utf8");
}

function parseHexToken(css: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(match, `Expected CSS token ${name} to be a 6-digit hex color`);
  return match[1];
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function blendHex(fgHex: string, bgHex: string, alpha: number): string {
  const fg = fgHex.replace("#", "");
  const bg = bgHex.replace("#", "");
  const mix = (offset: number) => {
    const f = parseInt(fg.slice(offset, offset + 2), 16);
    const b = parseInt(bg.slice(offset, offset + 2), 16);
    return Math.round(f * alpha + b * (1 - alpha))
      .toString(16)
      .padStart(2, "0");
  };
  return `#${mix(0)}${mix(2)}${mix(4)}`;
}

function cssRuleBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `Expected CSS rule block for ${selector}`);
  return match[1];
}

function minPxFromRemOrPx(value: string): number {
  const trimmed = value.trim();
  if (trimmed.endsWith("rem")) return parseFloat(trimmed) * 16;
  if (trimmed.endsWith("px")) return parseFloat(trimmed);
  return Number.NaN;
}

describe("rovingRadio helper", () => {
  test("moves forward, backward, wraps, and jumps to Home/End", () => {
    assert.equal(nextRadioIndex("ArrowRight", 0, 3), 1);
    assert.equal(nextRadioIndex("ArrowDown", 2, 3), 0);
    assert.equal(nextRadioIndex("ArrowLeft", 0, 3), 2);
    assert.equal(nextRadioIndex("ArrowUp", 1, 3), 0);
    assert.equal(nextRadioIndex("Home", 2, 3), 0);
    assert.equal(nextRadioIndex("End", 0, 3), 2);
    assert.equal(nextRadioIndex("Enter", 1, 3), null);
    assert.equal(nextRadioIndex("ArrowRight", 0, 0), null);
  });
});

describe("formatHoursSpoken helper", () => {
  test("formats hours and minutes into natural speech", () => {
    assert.equal(formatHoursSpoken(0), "0 minutes");
    assert.equal(formatHoursSpoken(1 / 60), "1 minute");
    assert.equal(formatHoursSpoken(0.5), "30 minutes");
    assert.equal(formatHoursSpoken(1), "1 hour");
    assert.equal(formatHoursSpoken(4), "4 hours");
    assert.equal(formatHoursSpoken(1.5), "1 hour 30 minutes");
    assert.equal(formatHoursSpoken(12_000), "12k hours");
  });
});

describe("dialog focus trap and return focus guards", () => {
  test("DecisionSheet and ConfirmDialog wire Tab trap and Escape", () => {
    const decisionSheet = read("src/components/DecisionSheet.tsx");
    const confirmDialog = read("src/components/ConfirmDialog.tsx");
    const focusTrap = read("src/lib/focusTrap.ts");

    assert.match(focusTrap, /export function trapFocusKeyDown/);
    assert.match(decisionSheet, /trapFocusKeyDown/);
    assert.match(decisionSheet, /event\.key === "Tab"/);
    assert.match(decisionSheet, /event\.key === "Escape"/);
    assert.match(decisionSheet, /returnFocusRef/);

    assert.match(confirmDialog, /trapFocusKeyDown/);
    assert.match(confirmDialog, /e\.key === "Tab"/);
    assert.match(confirmDialog, /e\.key === "Escape"/);
    assert.match(confirmDialog, /triggerRef\.current/);
    assert.match(confirmDialog, /trigger\.focus\(\)/);
  });
});

describe("radiogroup roving tabindex guards", () => {
  test("AppearanceControls, ShareCard, and RateEstimator use roving tabindex + arrows", () => {
    for (const file of [
      "src/components/AppearanceControls.tsx",
      "src/components/ShareCard.tsx",
      "src/components/RateEstimator.tsx",
    ]) {
      const source = read(file);
      assert.match(source, /role="radiogroup"/, `${file} should declare role="radiogroup"`);
      assert.match(source, /role="radio"/, `${file} should declare role="radio"`);
      assert.match(source, /aria-checked=/, `${file} should declare aria-checked`);
      assert.match(source, /tabIndex=\{active \? 0 : -1\}/, `${file} should use roving tabIndex`);
      assert.match(source, /nextRadioIndex/, `${file} should use nextRadioIndex for arrow/Home/End`);
    }
  });
});

describe("semantics, expandable cards, landmarks, and skip link guards", () => {
  test("TappableExpandCard avoids nested interactive inside role=button", () => {
    const source = read("src/components/TappableExpandCard.tsx");
    assert.doesNotMatch(source, /role="button"/);
    assert.match(source, /<button[\s\S]*aria-expanded=\{open\}/);
    assert.match(source, /aria-controls=\{resolvedPanelId\}/);
    assert.match(source, /inert=\{!open \|\| undefined\}/);
  });

  test("CompareClient has h1 headings and full-sentence live announcement", () => {
    const compare = read("src/app/c/CompareClient.tsx");
    assert.match(compare, /<h1 className="compare-ritual-price/);
    assert.match(compare, /<h1 className="text-\[var\(--subtle\)\]/);
    assert.match(compare, /formatHoursSpoken\(myResult\.hours\)/);
    assert.match(compare, /aria-live="polite" aria-atomic="true"/);
    assert.match(compare, /id="main-content"/);
  });

  test("ResultCard announces full sentence and hides decorative dot", () => {
    const resultCard = read("src/components/ResultCard.tsx");
    assert.match(resultCard, /formatHoursSpoken\(result\.hours\)/);
    assert.match(resultCard, /is \$\{formatHoursSpoken\(result\.hours\)\} of \$\{workOwner\}/);
    assert.match(resultCard, /aria-hidden="true">·<\/span>/);
  });

  test("SettingsSection avoids header landmarks and DesktopShell hides aside on mobile", () => {
    const settingsSection = read("src/components/SettingsSection.tsx");
    assert.doesNotMatch(settingsSection, /<header\b/);
    assert.match(settingsSection, /<div className="settings-section-head">/);

    const desktopShell = read("src/components/DesktopShell.tsx");
    assert.match(desktopShell, /hidden=\{!isDesktop\}/);
    assert.match(desktopShell, /aria-hidden=\{!isDesktop \|\| undefined\}/);

    const desktopCss = read("src/app/styles/desktop.css");
    const mobileContext = cssRuleBlock(desktopCss, ".desktop-context");
    assert.match(mobileContext, /display:\s*none/);
    assert.match(mobileContext, /visibility:\s*hidden/);
  });

  test("Home decision chips drop redundant aria-disabled and layout has skip link", () => {
    const home = read("src/app/page.tsx");
    assert.doesNotMatch(home, /aria-disabled=\{decisionCommitted\}/);
    assert.match(home, /disabled=\{decisionCommitted \|\| resultsLeaving\}/);
    assert.match(home, /id="main-content"/);

    const layout = read("src/app/layout.tsx");
    assert.match(layout, /href="#main-content" className="skip-link"/);
    assert.match(layout, /Skip to main content/);

    for (const file of [
      "src/app/feed/page.tsx",
      "src/app/history/page.tsx",
      "src/app/settings/page.tsx",
      "src/components/LegalShell.tsx",
      "src/app/c/page.tsx",
    ]) {
      assert.match(read(file), /id="main-content"/, `${file} should expose #main-content`);
    }
  });
});

describe("CSS input font size >= 16px guards", () => {
  test("base and compact input/select/textarea rules enforce >= 1rem", () => {
    const baseCss = read("src/app/styles/base.css");
    assert.match(baseCss, /input,\s*select,\s*textarea\s*\{[^}]*font-size:\s*1rem/);

    const formsCss = read("src/app/styles/forms.css");
    const feedCss = read("src/app/styles/feed-shared.css");
    const primitivesCss = read("src/app/styles/primitives.css");

    const checks: [string, string][] = [
      [cssRuleBlock(formsCss, ".unit-compact-input input"), ".unit-compact-input input"],
      [cssRuleBlock(formsCss, ".text-field-compact"), ".text-field-compact"],
      [cssRuleBlock(formsCss, ".text-field"), ".text-field"],
      [cssRuleBlock(formsCss, ".select-field"), ".select-field"],
      [cssRuleBlock(formsCss, ".select-field-compact"), ".select-field-compact"],
      [cssRuleBlock(formsCss, ".caption-field"), ".caption-field"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .money-field-compact"), ".feed-edit-panel-compact .money-field-compact"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .money-field-compact input"), ".feed-edit-panel-compact .money-field-compact input"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .text-field-compact"), ".feed-edit-panel-compact .text-field-compact"],
      [cssRuleBlock(primitivesCss, ".share-fallback-url"), ".share-fallback-url"],
    ];

    for (const [block, label] of checks) {
      const m = block.match(/font-size:\s*([0-9.]+(?:rem|px))/);
      assert.ok(m, `${label} should declare font-size`);
      assert.ok(minPxFromRemOrPx(m[1]) >= 16, `${label} font-size ${m[1]} must be >= 16px`);
    }
  });
});

describe("CSS touch target >= 44px guards", () => {
  test("interactive controls enforce min-height/height >= 44px", () => {
    const formsCss = read("src/app/styles/forms.css");
    const feedCss = read("src/app/styles/feed-shared.css");
    const historyCss = read("src/app/styles/history.css");
    const settingsCss = read("src/app/styles/settings.css");
    const shareCss = read("src/app/styles/share.css");
    const primitivesCss = read("src/app/styles/primitives.css");
    const homeCss = read("src/app/styles/home.css");
    const compareCss = read("src/app/styles/compare.css");

    const minHeightChecks: [string, string][] = [
      [cssRuleBlock(primitivesCss, ".ga-consent-copy a"), ".ga-consent-copy a"],
      [cssRuleBlock(primitivesCss, ".link-action"), ".link-action"],
      [cssRuleBlock(shareCss, ".share-format-pill-option"), ".share-format-pill-option"],
      [cssRuleBlock(settingsCss, ".segmented-item"), ".segmented-item"],
      [cssRuleBlock(formsCss, ".chip-compact"), ".chip-compact"],
      [cssRuleBlock(formsCss, ".unit-compact-input"), ".unit-compact-input"],
      [cssRuleBlock(formsCss, ".unit-compact-input input"), ".unit-compact-input input"],
      [cssRuleBlock(formsCss, ".money-field input"), ".money-field input"],
      [cssRuleBlock(formsCss, ".money-field-compact"), ".money-field-compact"],
      [cssRuleBlock(formsCss, ".money-field-compact input"), ".money-field-compact input"],
      [cssRuleBlock(formsCss, ".select-field-compact"), ".select-field-compact"],
      [cssRuleBlock(formsCss, ".caption-field"), ".caption-field"],
      [cssRuleBlock(homeCss, ".cash-amount-field input"), ".cash-amount-field input"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .money-field-compact"), ".feed-edit-panel-compact .money-field-compact"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .money-field-compact input"), ".feed-edit-panel-compact .money-field-compact input"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .text-field-compact"), ".feed-edit-panel-compact .text-field-compact"],
      [cssRuleBlock(feedCss, ".feed-edit-panel-compact .feed-edit-actions .destructive-action"), ".feed-edit-panel-compact .feed-edit-actions .destructive-action"],
      [cssRuleBlock(feedCss, ".feed-edit-actions .destructive-action"), ".feed-edit-actions .destructive-action"],
      [cssRuleBlock(compareCss, ".compare-ritual details summary"), ".compare-ritual details summary"],
    ];

    for (const [block, label] of minHeightChecks) {
      const m = block.match(/min-height:\s*([0-9.]+px)/);
      assert.ok(m, `${label} should declare min-height in px`);
      assert.ok(parseFloat(m[1]) >= 44, `${label} min-height ${m[1]} must be >= 44px`);
    }

    const chipCompact = cssRuleBlock(formsCss, ".chip-compact");
    const chipMinW = chipCompact.match(/min-width:\s*([0-9.]+px)/);
    assert.ok(chipMinW && parseFloat(chipMinW[1]) >= 44, ".chip-compact min-width must be >= 44px");

    const deleteIcon = cssRuleBlock(historyCss, ".history-delete-icon");
    const delW = deleteIcon.match(/width:\s*([0-9.]+px)/);
    const delH = deleteIcon.match(/height:\s*([0-9.]+px)/);
    assert.ok(delW && parseFloat(delW[1]) >= 44, ".history-delete-icon width must be >= 44px");
    assert.ok(delH && parseFloat(delH[1]) >= 44, ".history-delete-icon height must be >= 44px");
  });
});

describe("WCAG AA contrast token math guards", () => {
  test("primary, destructive, subtle, action-text, and nav muted pass 4.5:1", () => {
    const tokens = read("src/app/styles/tokens.css");
    const light = read("src/app/styles/theme-light.css");

    // Primary button stops & --action-strong vs #ffffff in dark and light
    for (const [label, css] of [["dark", tokens], ["light", light]] as const) {
      for (const token of ["--action-strong", "--action-grad-start", "--action-grad-mid", "--action-grad-end"]) {
        const hex = parseHexToken(css, token);
        const ratio = contrastRatio("#ffffff", hex);
        assert.ok(ratio >= 4.5, `${label} ${token} (${hex}) vs white is ${ratio.toFixed(2)}:1 (<4.5)`);
      }
    }

    // Destructive text & hover filled state
    const darkDestrText = parseHexToken(tokens, "--destructive-text");
    const darkDestrFill = parseHexToken(tokens, "--destructive-fill");
    const darkSurface = parseHexToken(tokens, "--surface");
    const darkRaised = parseHexToken(tokens, "--surface-raised");
    assert.ok(contrastRatio(darkDestrText, darkSurface) >= 4.5);
    assert.ok(contrastRatio(darkDestrText, darkRaised) >= 4.5);
    assert.ok(contrastRatio("#ffffff", darkDestrFill) >= 4.5);

    const lightDestrText = parseHexToken(light, "--destructive-text");
    const lightDestrFill = parseHexToken(light, "--destructive-fill");
    const lightSurface = parseHexToken(light, "--surface");
    const lightRaised = parseHexToken(light, "--surface-raised");
    assert.ok(contrastRatio(lightDestrText, lightSurface) >= 4.5);
    assert.ok(contrastRatio(lightDestrText, lightRaised) >= 4.5);
    assert.ok(contrastRatio("#ffffff", lightDestrFill) >= 4.5);

    // Dark --subtle vs #171722 and #07070b, and darker than --muted
    const darkBg = parseHexToken(tokens, "--background");
    const darkSubtle = parseHexToken(tokens, "--subtle");
    const darkMuted = parseHexToken(tokens, "--muted");
    assert.ok(contrastRatio(darkSubtle, darkRaised) >= 4.5);
    assert.ok(contrastRatio(darkSubtle, darkBg) >= 4.5);
    assert.ok(relativeLuminance(darkSubtle) < relativeLuminance(darkMuted));

    // Rate-estimator trigger text on tinted background
    const lightAction = parseHexToken(light, "--action");
    const lightActionText = parseHexToken(light, "--action-text");
    const lightTintBg = blendHex(lightAction, "#eaf0ff", 0.11);
    assert.ok(contrastRatio(lightActionText, lightTintBg) >= 4.5);

    const darkAction = parseHexToken(tokens, "--action");
    const darkActionText = parseHexToken(tokens, "--action-text");
    const darkTintBg = blendHex(darkAction, darkRaised, 0.11);
    assert.ok(contrastRatio(darkActionText, darkTintBg) >= 4.5);

    // Inactive nav labels
    const lightMuted = parseHexToken(light, "--muted");
    assert.ok(contrastRatio(lightMuted, lightRaised) >= 4.5);
    assert.ok(contrastRatio(darkMuted, darkBg) >= 4.5);
  });
});

describe("focus-visible, reduced motion, and safe-area guards", () => {
  test("restored focus outlines, reduced-motion loader stop, and safe-area insets", () => {
    const historyCss = read("src/app/styles/history.css");
    assert.match(cssRuleBlock(historyCss, ".history-delete-icon:focus-visible"), /outline:\s*3px solid var\(--focus\)/);
    assert.match(cssRuleBlock(historyCss, ".history-item-tappable:focus-visible,\n.feed-item-tappable:focus-visible"), /outline:\s*3px solid var\(--focus\)/);

    const feedCss = read("src/app/styles/feed-shared.css");
    assert.match(feedCss, /outline:\s*3px solid var\(--focus\)/);

    const loadingCss = read("src/app/styles/loading.css");
    assert.match(loadingCss, /html\[data-reduce-motion="true"\] \.bounce-loader-circle[\s\S]*animation:\s*none !important/);
    assert.match(loadingCss, /@media \(prefers-reduced-motion: reduce\)/);

    const overlaysCss = read("src/app/styles/overlays.css");
    assert.match(overlaysCss, /env\(safe-area-inset-top/);
    assert.match(overlaysCss, /env\(safe-area-inset-bottom/);

    const primitivesCss = read("src/app/styles/primitives.css");
    assert.match(cssRuleBlock(primitivesCss, ".ga-consent"), /env\(safe-area-inset-left/);
    assert.match(cssRuleBlock(primitivesCss, ".ga-consent"), /env\(safe-area-inset-right/);

    const settingsCss = read("src/app/styles/settings.css");
    assert.match(cssRuleBlock(settingsCss, ".settings-save-float"), /env\(safe-area-inset-bottom/);
    assert.match(cssRuleBlock(settingsCss, ".settings-save-float"), /env\(safe-area-inset-left/);
  });
});
