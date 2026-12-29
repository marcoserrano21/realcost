import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { formatHours } from "../lib/calc.ts";
import {
  HOURS_MOTION_DURATION_MS,
  clampProgress,
  easeOutHours,
  interpolateHours,
  resolveHoursReducedMotion,
  sanitizeHours,
  shouldAnimateHours,
  stableHoursCharWidth,
  stepHoursAnimation,
} from "../lib/hoursMotion.ts";

const ROOT = process.cwd();

describe("easeOutHours", () => {
  test("hits exact endpoints and clamps out-of-range or NaN inputs", () => {
    assert.equal(easeOutHours(0), 0);
    assert.equal(easeOutHours(1), 1);
    assert.equal(easeOutHours(-0.5), 0);
    assert.equal(easeOutHours(1.5), 1);
    assert.equal(easeOutHours(Number.NaN), 1);
    assert.equal(easeOutHours(Number.POSITIVE_INFINITY), 1);
    assert.equal(easeOutHours(Number.NEGATIVE_INFINITY), 1);
  });

  test("is strictly monotonically increasing and decelerating on (0, 1)", () => {
    const samples = [0, 0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 0.9, 1];
    let prev = -1;
    for (const p of samples) {
      const eased = easeOutHours(p);
      assert.ok(eased > prev, `expected easeOutHours(${p})=${eased} > ${prev}`);
      assert.ok(eased >= 0 && eased <= 1, `expected eased value in [0, 1], got ${eased}`);
      prev = eased;
    }
    assert.ok(easeOutHours(0.5) > 0.5, "ease-out cubic should be past midpoint at t=0.5");
  });
});

describe("clampProgress and sanitizeHours", () => {
  test("clamps elapsed time and handles non-positive or invalid durations", () => {
    assert.equal(clampProgress(-25, 600), 0);
    assert.equal(clampProgress(0, 600), 0);
    assert.equal(clampProgress(300, 600), 0.5);
    assert.equal(clampProgress(600, 600), 1);
    assert.equal(clampProgress(950, 600), 1);
    assert.equal(clampProgress(Number.NaN, 600), 0);
    assert.equal(clampProgress(100, 0), 1);
    assert.equal(clampProgress(100, -100), 1);
    assert.equal(clampProgress(100, Number.NaN), 1);
  });

  test("sanitizes negative and non-finite hours to 0", () => {
    assert.equal(sanitizeHours(-5), 0);
    assert.equal(sanitizeHours(Number.NaN), 0);
    assert.equal(sanitizeHours(Number.POSITIVE_INFINITY), 0);
    assert.equal(sanitizeHours(0), 0);
    assert.equal(sanitizeHours(3.25), 3.25);
  });
});

describe("interpolateHours", () => {
  test("interpolates count up and count down with exact endpoints", () => {
    assert.equal(interpolateHours(1, 5, 0), 1);
    assert.equal(interpolateHours(1, 5, 1), 5);
    const upMid = interpolateHours(1, 5, 0.5);
    assert.ok(upMid > 3 && upMid < 5, `expected eased count-up midpoint in (3, 5), got ${upMid}`);

    assert.equal(interpolateHours(10, 2, 0), 10);
    assert.equal(interpolateHours(10, 2, 1), 2);
    const downMid = interpolateHours(10, 2, 0.5);
    assert.ok(downMid > 2 && downMid < 6, `expected eased count-down midpoint in (2, 6), got ${downMid}`);

    assert.equal(interpolateHours(4, 4, 0.5), 4);
  });

  test("sanitizes invalid start/end inputs", () => {
    assert.equal(interpolateHours(-3, 4, 0), 0);
    assert.equal(interpolateHours(2, Number.NaN, 1), 0);
    assert.equal(interpolateHours(1, 6, Number.NaN), 6);
  });
});

describe("stepHoursAnimation", () => {
  test("returns final value immediately when reducedMotion is true", () => {
    assert.deepEqual(
      stepHoursAnimation({ from: 1, to: 8, elapsedMs: 0, reducedMotion: true }),
      { value: 8, done: true }
    );
    assert.deepEqual(
      stepHoursAnimation({ from: 10, to: 2, elapsedMs: 0, reducedMotion: true }),
      { value: 2, done: true }
    );
  });

  test("short-circuits when from equals to", () => {
    assert.deepEqual(
      stepHoursAnimation({ from: 3.5, to: 3.5, elapsedMs: 0 }),
      { value: 3.5, done: true }
    );
  });

  test("steps through start, intermediate, and exact completion frames", () => {
    assert.equal(HOURS_MOTION_DURATION_MS, 600);

    const start = stepHoursAnimation({ from: 2, to: 10, elapsedMs: 0 });
    assert.deepEqual(start, { value: 2, done: false });

    const mid = stepHoursAnimation({ from: 2, to: 10, elapsedMs: 300, durationMs: 600 });
    assert.equal(mid.done, false);
    assert.ok(mid.value > 2 && mid.value < 10, `expected mid value in (2, 10), got ${mid.value}`);

    const end = stepHoursAnimation({ from: 2, to: 10, elapsedMs: 600, durationMs: 600 });
    assert.deepEqual(end, { value: 10, done: true });

    const past = stepHoursAnimation({ from: 2, to: 10, elapsedMs: 900, durationMs: 600 });
    assert.deepEqual(past, { value: 10, done: true });
  });
});

describe("formatHours integration during animation", () => {
  test("every sampled frame formats cleanly and lands exactly on formatHours(target)", () => {
    const cases: [number, number, string][] = [
      [0.5, 1.5, "1h 30m"],
      [6, 1, "1h"],
      [0, 6.316, "6h 19m"],
      [9_500, 12_500, "12.5k h"],
      [500_000, 2_500_000, "2.5M h"],
    ];

    for (const [from, to, expectedFinal] of cases) {
      for (let i = 0; i <= 24; i++) {
        const elapsedMs = (i / 24) * HOURS_MOTION_DURATION_MS;
        const step = stepHoursAnimation({ from, to, elapsedMs });
        const label = formatHours(step.value);
        assert.ok(label.length > 0);
        assert.doesNotMatch(label, /NaN|undefined|Infinity/);
        assert.doesNotMatch(label, /\b60m\b/, `unexpected 60m rounding artifact for ${step.value}: ${label}`);
      }
      const finalStep = stepHoursAnimation({ from, to, elapsedMs: HOURS_MOTION_DURATION_MS });
      assert.equal(finalStep.done, true);
      assert.equal(formatHours(finalStep.value), expectedFinal);
      assert.equal(formatHours(finalStep.value), formatHours(to));
    }
  });
});

describe("resolveHoursReducedMotion and shouldAnimateHours", () => {
  test("honors data-reduce-motion, app motion setting, and system preference", () => {
    assert.equal(
      resolveHoursReducedMotion({ dataReduceMotion: "true", appMotion: "full", systemPrefersReduced: false }),
      true
    );
    assert.equal(
      resolveHoursReducedMotion({ dataReduceMotion: "false", appMotion: "reduced", systemPrefersReduced: false }),
      true
    );
    assert.equal(
      resolveHoursReducedMotion({ appMotion: "system", systemPrefersReduced: true }),
      true
    );
    assert.equal(
      resolveHoursReducedMotion({ appMotion: "system", systemPrefersReduced: false }),
      false
    );
    assert.equal(
      resolveHoursReducedMotion({ appMotion: "full", systemPrefersReduced: true }),
      false
    );
    assert.equal(resolveHoursReducedMotion({}), false);
  });

  test("shouldAnimateHours gates on reduced motion and value change", () => {
    assert.equal(shouldAnimateHours(1, 5, false), true);
    assert.equal(shouldAnimateHours(5, 1, false), true);
    assert.equal(shouldAnimateHours(1, 5, true), false);
    assert.equal(shouldAnimateHours(3, 3, false), false);
    assert.equal(shouldAnimateHours(-1, 0, false), false);
  });
});

describe("stableHoursCharWidth", () => {
  test("allocates enough character width for start, target, and intermediate strings", () => {
    assert.equal(stableHoursCharWidth(0.25, 0.75), 6);
    assert.ok(stableHoursCharWidth(0.5, 2) >= "2h 59m".length);
    assert.ok(stableHoursCharWidth(1, 24) >= "24h 59m".length);
    assert.ok(stableHoursCharWidth(120, 5) >= "120h 59m".length);
    assert.ok(stableHoursCharWidth(9_500, 12_500) >= "9999h 59m".length);
    assert.ok(stableHoursCharWidth(12_500, 9_500) >= "9999h 59m".length);
    assert.ok(stableHoursCharWidth(12_000, 25_000) >= "12.5k h".length);
    assert.ok(stableHoursCharWidth(1_200_000, 2_500_000) >= "2.5M h".length);
  });
});

describe("ResultCard source guards", () => {
  test("uses rAF count motion, reduced-motion checks, tabular-nums, and final-only aria-live", () => {
    const source = readFileSync(path.join(ROOT, "src/components/ResultCard.tsx"), "utf8");
    assert.match(source, /requestAnimationFrame/);
    assert.match(source, /cancelAnimationFrame/);
    assert.match(source, /formatHours\(/);
    assert.match(source, /prefers-reduced-motion: reduce/);
    assert.match(source, /getMotionPreference/);
    assert.match(source, /data-reduce-motion/);
    assert.match(source, /aria-live="polite" aria-atomic="true"/);
    assert.match(source, /formatHoursSpoken\(result\.hours\)/);
    assert.match(source, /className="hours-display mt-2" aria-hidden="true"/);
    assert.match(source, /tabular-nums/);
    assert.doesNotMatch(source, /key=\{hoursLabel\}/);
  });
});
