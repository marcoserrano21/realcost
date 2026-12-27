import assert from "node:assert/strict";
import test from "node:test";
import {
  REVEAL_HISTORY_KEY,
  buildRevealHistoryState,
  clearRevealHistoryState,
  isRevealHistoryState,
  shouldRevealFromHistoryState,
} from "../lib/compareHistory.ts";
import {
  MAX_ESTIMATED_WAGE,
  RATE_ESTIMATE_MODES,
  estimateHourlyRate,
  formatEstimatedRateLabel,
  formatEstimatedWage,
  getRateEstimateModeConfig,
} from "../lib/rateEstimator.ts";
import { activeTabIndex, nextNavCondensedState } from "../lib/tabBarScroll.ts";

test("estimateHourlyRate computes salaried, freelance, and irregular rough take-home rates", () => {
  const salaried = estimateHourlyRate({
    annualPay: 60_000,
    hoursPerWeek: 40,
    weeksPerYear: 50,
    taxPercent: 25,
  });
  assert.deepEqual(salaried, {
    hourlyRate: 22.5,
    estimatedTakeHomeAnnual: 45_000,
    annualHours: 2000,
    clamped: false,
  });

  const freelanceConfig = getRateEstimateModeConfig("freelance");
  const freelance = estimateHourlyRate({
    annualPay: 90_000,
    hoursPerWeek: freelanceConfig.hoursPerWeek,
    weeksPerYear: freelanceConfig.weeksPerYear,
    taxPercent: freelanceConfig.taxPercent,
  });
  assert.ok(freelance);
  assert.equal(freelance.estimatedTakeHomeAnnual, 63_000);
  assert.equal(freelance.annualHours, 1380);
  assert.equal(freelance.hourlyRate, 45.65);
  assert.equal(freelance.clamped, false);

  const alreadyTakeHome = estimateHourlyRate({
    annualPay: 50_000,
    hoursPerWeek: 40,
    weeksPerYear: 50,
    taxPercent: 0,
  });
  assert.ok(alreadyTakeHome);
  assert.equal(alreadyTakeHome.hourlyRate, 25);
  assert.equal(alreadyTakeHome.estimatedTakeHomeAnnual, 50_000);

  assert.equal(RATE_ESTIMATE_MODES.length, 3);
  assert.deepEqual(
    RATE_ESTIMATE_MODES.map((m) => m.id),
    ["salaried", "freelance", "irregular"]
  );
});

test("estimateHourlyRate clamps extreme values and rejects invalid inputs", () => {
  const clamped = estimateHourlyRate({
    annualPay: 100_000_000,
    hoursPerWeek: 10,
    weeksPerYear: 10,
    taxPercent: 0,
  });
  assert.ok(clamped);
  assert.equal(clamped.hourlyRate, MAX_ESTIMATED_WAGE);
  assert.equal(clamped.clamped, true);

  const invalidCases = [
    { annualPay: 0, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: 25 },
    { annualPay: -50_000, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: 25 },
    { annualPay: Number.NaN, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: 25 },
    { annualPay: 60_000, hoursPerWeek: 0, weeksPerYear: 50, taxPercent: 25 },
    { annualPay: 60_000, hoursPerWeek: 169, weeksPerYear: 50, taxPercent: 25 },
    { annualPay: 60_000, hoursPerWeek: 40, weeksPerYear: 0, taxPercent: 25 },
    { annualPay: 60_000, hoursPerWeek: 40, weeksPerYear: 53, taxPercent: 25 },
    { annualPay: 60_000, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: -1 },
    { annualPay: 60_000, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: 100 },
    { annualPay: Number.POSITIVE_INFINITY, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: 20 },
    { annualPay: 1, hoursPerWeek: 40, weeksPerYear: 50, taxPercent: 0 }, // < $0.01/hr
  ];

  for (const input of invalidCases) {
    assert.equal(estimateHourlyRate(input), null, JSON.stringify(input));
  }
});

test("rate estimator formatters handle integers, decimals, and invalid values", () => {
  assert.equal(formatEstimatedWage(25), "25");
  assert.equal(formatEstimatedWage(22.5), "22.5");
  assert.equal(formatEstimatedWage(28.134), "28.13");
  assert.equal(formatEstimatedWage(0), "");
  assert.equal(formatEstimatedWage(Number.NaN), "");

  assert.equal(formatEstimatedRateLabel(25), "~$25");
  assert.equal(formatEstimatedRateLabel(22.5), "~$22.50");
  assert.equal(formatEstimatedRateLabel(28.134), "~$28.13");
  assert.equal(formatEstimatedRateLabel(-5), "");
});

test("compareHistory helpers manage reveal flag without leaking rate or price data", () => {
  const existing = { __NA: true, _N: 1, custom: "keep" };
  const next = buildRevealHistoryState(existing);

  assert.equal(next.__NA, true);
  assert.equal(next._N, 1);
  assert.equal(next.custom, "keep");
  assert.equal(next[REVEAL_HISTORY_KEY], true);
  assert.equal(Object.keys(next).some((k) => /wage|rate|price|hour/i.test(k)), false);

  assert.equal(isRevealHistoryState(next), true);
  assert.equal(isRevealHistoryState(existing), false);
  assert.equal(isRevealHistoryState(null), false);
  assert.equal(isRevealHistoryState([REVEAL_HISTORY_KEY]), false);
  assert.equal(isRevealHistoryState("reveal"), false);

  assert.equal(shouldRevealFromHistoryState(next, true), true);
  assert.equal(shouldRevealFromHistoryState(next, false), false);
  assert.equal(shouldRevealFromHistoryState(existing, true), false);

  const cleared = clearRevealHistoryState(next);
  assert.equal(cleared.__NA, true);
  assert.equal(cleared.custom, "keep");
  assert.equal(REVEAL_HISTORY_KEY in cleared, false);
  assert.deepEqual(clearRevealHistoryState(null), {});
});

test("nextNavCondensedState condenses on scroll down and restores on up, top, bottom, short page, and reduced motion", () => {
  // Condense on meaningful scroll down
  assert.equal(
    nextNavCondensedState({
      scrollY: 120,
      prevScrollY: 80,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: false,
      reducedMotion: false,
    }),
    true
  );

  // Hysteresis ignores tiny downward jitter
  assert.equal(
    nextNavCondensedState({
      scrollY: 88,
      prevScrollY: 80,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: false,
      reducedMotion: false,
    }),
    false
  );
  // Hysteresis keeps condensed state on tiny upward jitter
  assert.equal(
    nextNavCondensedState({
      scrollY: 195,
      prevScrollY: 200,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: true,
      reducedMotion: false,
    }),
    true
  );

  // Restores on meaningful scroll up
  assert.equal(
    nextNavCondensedState({
      scrollY: 180,
      prevScrollY: 200,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: true,
      reducedMotion: false,
    }),
    false
  );

  // Restores near top
  assert.equal(
    nextNavCondensedState({
      scrollY: 20,
      prevScrollY: 80,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: true,
      reducedMotion: false,
    }),
    false
  );

  // Restores near bottom
  assert.equal(
    nextNavCondensedState({
      scrollY: 780,
      prevScrollY: 700,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: true,
      reducedMotion: false,
    }),
    false
  );

  // Never condenses on short pages
  assert.equal(
    nextNavCondensedState({
      scrollY: 60,
      prevScrollY: 10,
      viewportHeight: 800,
      documentHeight: 850,
      currentlyCondensed: true,
      reducedMotion: false,
    }),
    false
  );

  // Never condenses with reduced motion
  assert.equal(
    nextNavCondensedState({
      scrollY: 200,
      prevScrollY: 100,
      viewportHeight: 800,
      documentHeight: 1600,
      currentlyCondensed: false,
      reducedMotion: true,
    }),
    false
  );
});

test("activeTabIndex resolves matching tab route or -1", () => {
  const hrefs = ["/", "/feed", "/history", "/settings"];
  assert.equal(activeTabIndex("/", hrefs), 0);
  assert.equal(activeTabIndex("/feed", hrefs), 1);
  assert.equal(activeTabIndex("/history", hrefs), 2);
  assert.equal(activeTabIndex("/settings", hrefs), 3);
  assert.equal(activeTabIndex("/unknown", hrefs), -1);
  assert.equal(activeTabIndex(null, hrefs), -1);
});
