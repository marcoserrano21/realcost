import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  GA_DISMISS_KEY,
  GA_MEASUREMENT_ID,
  GA_REOPEN_EVENT,
  privacyBlocked,
  requestGaConsentReview,
  safePagePath,
} from "../lib/ga4.ts";
import { sanitizeProps } from "../lib/analyticsProps.ts";

const ga4Source = readFileSync(new URL("../lib/ga4.ts", import.meta.url), "utf8");
const analyticsSource = readFileSync(new URL("../lib/analytics.ts", import.meta.url), "utf8");

test("measurement id is Marco's RealCost stream", () => {
  assert.equal(GA_MEASUREMENT_ID, "G-W7ZDV63TBF");
});

test("DNT and GPC block analytics", () => {
  assert.equal(privacyBlocked({ doNotTrack: "1" }), true);
  assert.equal(privacyBlocked({ globalPrivacyControl: true }), true);
  assert.equal(privacyBlocked({ doNotTrack: "0" }), false);
  assert.equal(privacyBlocked({}), false);
});

test("page path strips share-link price and hours query", () => {
  assert.equal(safePagePath("/c?p=150&h=3-5"), "/c");
  assert.equal(safePagePath("https://realcost-xi.vercel.app/c?price=80&hours=4#x"), "/c");
  assert.equal(safePagePath("/settings"), "/settings");
  assert.equal(safePagePath("/?wage=23.47"), "/");
});

test("tag loads only behind consent check", () => {
  assert.match(ga4Source, /function loadGa4\(\) \{\n  if \(typeof window === "undefined" \|\| loadStarted \|\| !hasGaConsent\(\)\) return;/);
  assert.match(ga4Source, /send_page_view: false/);
  assert.match(ga4Source, /allow_ad_personalization_signals: false/);
});

test("GA4 mirror receives only sanitized allowlist props", () => {
  assert.match(analyticsSource, /gaEvent\(payload\.event, payload\.props\)/);
  const wage = 23.47;
  const dirty = {
    method: "copy",
    wage: "23.47",
    hourlyWage: "23.47",
    price: "150",
    hours: "6.39",
    name: "Marco",
    challenge: "23.47",
  };
  const clean = sanitizeProps("share_completed", dirty, { wage });
  assert.deepEqual(clean, { method: "copy" });
  const serialized = JSON.stringify(clean);
  for (const banned of ["23.47", "150", "6.39", "Marco", "wage", "price", "hours"]) {
    assert.equal(serialized.includes(banned), false, `leaked ${banned}`);
  }
});

test("no wage, price, or hours keys anywhere in GA4 module", () => {
  assert.doesNotMatch(ga4Source, /hourlyWage|getUnits|localStorage\.getItem\("realcost:(?!ga-)/);
});

test("gtag stub pushes arguments object, not a rest array", () => {
  // gtag.js silently drops array dataLayer entries: tag loads, zero hits.
  assert.match(ga4Source, /window\.dataLayer\?\.push\(arguments\)/);
  assert.doesNotMatch(ga4Source, /function gtag\(\.\.\./);
  assert.doesNotMatch(ga4Source, /dataLayer\?\.push\(args\)/);
});

test("CSP allows GA4 hosts so consented tag can load", () => {
  const config = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /script-src[^"]*https:\/\/www\.googletagmanager\.com/);
  assert.match(config, /connect-src[^"]*https:\/\/\*\.google-analytics\.com/);
  assert.match(config, /img-src[^"]*https:\/\/www\.google-analytics\.com/);
});

test("requestGaConsentReview reopens banner without clearing saved choice", () => {
  const removed: string[] = [];
  const events: string[] = [];
  const result = requestGaConsentReview(
    {},
    {
      session: { removeItem: (key) => removed.push(key) },
      dispatch: (eventName) => events.push(eventName),
    }
  );
  assert.equal(result, "reopened");
  assert.deepEqual(removed, [GA_DISMISS_KEY]);
  assert.deepEqual(events, [GA_REOPEN_EVENT]);
});

test("requestGaConsentReview is blocked under DNT and GPC without mutating state", () => {
  for (const nav of [{ doNotTrack: "1" }, { globalPrivacyControl: true }]) {
    const removed: string[] = [];
    const events: string[] = [];
    const result = requestGaConsentReview(nav, {
      session: { removeItem: (key) => removed.push(key) },
      dispatch: (eventName) => events.push(eventName),
    });
    assert.equal(result, "blocked");
    assert.deepEqual(removed, []);
    assert.deepEqual(events, []);
  }
});

test("AnalyticsChoiceControl reopens choice without calling clearGaConsent", () => {
  const componentSource = readFileSync(
    new URL("../components/AnalyticsConsent.tsx", import.meta.url),
    "utf8"
  );
  assert.match(componentSource, /requestGaConsentReview\(\)/);
  assert.doesNotMatch(componentSource, /clearGaConsent/);
  assert.match(componentSource, /disabled=\{blocked\}/);
});
