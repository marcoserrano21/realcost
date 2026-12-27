import type { Choice } from "./storage";
import { formatHours, formatMoney } from "./calc";

export type DecisionCopy = {
  title: string;
  body: string;
  primaryLabel: string;
};

/** Single gentle voice headline + body for the post-decision sheet. */
export function getDecisionCopy(
  choice: Choice,
  hours: number,
  price: number,
  weeklySkippedHours: number
): DecisionCopy {
  const h = formatHours(hours);
  const p = formatMoney(price);
  const weeklySkippedLabel = formatHours(weeklySkippedHours);

  switch (choice) {
    case "bought":
      return {
        title: "You bought it. That's okay.",
        body: `${p} was ${h} of your work. Enjoy it without the guilt trip.`,
        primaryLabel: "Got it",
      };
    case "thinking":
      return {
        title: "Good. Sit with it a little longer.",
        body: `Some decisions deserve a beat. Come back to this ${p} whenever you're ready.`,
        primaryLabel: "Okay",
      };
    case "skipped":
      return {
        title: "Nice pause.",
        body: `That's ${h} back in your pocket. You've paused ${weeklySkippedLabel} this week.`,
        primaryLabel: "Keep going",
      };
  }
}

export function getCompareIntroCopy(): string {
  return "No pressure. See what it means for your time, then decide.";
}

export function getCompareRevealCopy(): string {
  return "Money doesn't cost everyone the same.";
}

export function getFeedEmptyCopy(): string {
  return "Nothing shared yet. Send a price from Home and watch for replies here.";
}

export function getHistoryEmptyCopy(): string {
  return "Nothing logged yet. Your decisions will show up here once you start.";
}

export function getFocusLabel(focus: string): string {
  switch (focus) {
    case "shopping":
      return "shopping & style";
    case "eating_out":
      return "eating out";
    case "subscriptions":
      return "subscriptions";
    case "big_purchases":
      return "big-ticket items";
    case "impulse":
      return "impulse buys";
    default:
      return "your spending";
  }
}

/** Neutral weekly summary, not tied to personalization focus. */
export function getWeekSummaryLine(summary: {
  considered: number;
  skippedCount: number;
  skippedHours: number;
}): string {
  if (summary.considered === 0) {
    return "Every decision you log will show up here.";
  }
  const parts: string[] = [];
  parts.push(
    `${summary.considered} decision${summary.considered === 1 ? "" : "s"} this week`
  );
  if (summary.skippedCount > 0) {
    parts.push(
      `${summary.skippedCount} skipped (${summary.skippedHours.toFixed(1)}h paused)`
    );
  }
  return parts.join(" · ");
}
