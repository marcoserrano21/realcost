"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  benchmarkHoursForPrice,
  computeRealCost,
  formatHours,
  formatHoursSpoken,
  formatMoney,
  REFERENCE_HOURLY_WAGE,
} from "@/lib/calc";
import { clampWage } from "@/lib/limits";
import { addComparisonEntry, applyShareReaction, setName } from "@/lib/storage";
import { useComparisonLog, useUnits } from "@/lib/useLocalData";
import { getCompareIntroCopy, getCompareRevealCopy } from "@/lib/copy";
import { bandLabel, compareVerdict, decodeComparison, encodeComparison, hoursToBand, shareText } from "@/lib/sharing";
import { shareLink } from "@/lib/nativeShare";
import { formatShareFeedback, type ShareFeedback } from "@/lib/shareFeedback";
import { track } from "@/lib/analytics";
import { sanitizeDecimalInput } from "@/lib/numericInput";
import { triggerHaptic } from "@/lib/haptics";
import {
  buildRevealHistoryState,
  clearRevealHistoryState,
  isRevealHistoryState,
  shouldRevealFromHistoryState,
} from "@/lib/compareHistory";
import LifeSpanGloss from "@/components/LifeSpanGloss";
import PageEnter from "@/components/PageEnter";
import CopyConfirm from "@/components/CopyConfirm";
import ShareFeedbackNote from "@/components/ShareFeedbackNote";

function CompareBrandBar() {
  return (
    <header className="compare-brand-bar">
      <Link href="/" className="compare-brand-link" aria-label="RealCost — go to Home">
        <span className="brand-wordmark">RealCost</span>
      </Link>
      <Link href="/" className="compare-escape-link pressable">
        Home
      </Link>
    </header>
  );
}

export default function CompareClient() {
  const router = useRouter();
  const params = useSearchParams();
  const decoded = decodeComparison(params);
  const price = decoded?.price ?? 0;
  const senderBand = decoded?.band;
  const senderBandLabel = bandLabel(senderBand);
  const shareId = decoded?.shareId;
  const isReply = Boolean(decoded?.isReply);
  const [wageInput, setWageInput] = useState<string | null>(null);
  const [myName, setMyName] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [activeShareButton, setActiveShareButton] = useState<{
    target: "mine" | "react";
    label: string;
  } | null>(null);
  const [shareFeedback, setShareFeedback] = useState<ShareFeedback | null>(null);
  const [reacted, setReacted] = useState(false);
  const buttonTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const canRevealRef = useRef(false);
  const comparisons = useComparisonLog();
  const storedUnits = useUnits();

  useEffect(() => {
    return () => {
      if (buttonTimerRef.current != null) window.clearTimeout(buttonTimerRef.current);
      if (feedbackTimerRef.current != null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Prefill a returning visitor's saved rate until they type their own.
  // Read-only: revealing here never writes back to the device owner's units.
  const wage =
    wageInput ?? (storedUnits && storedUnits.hourlyWage > 0 ? String(storedUnits.hourlyWage) : "");

  useEffect(() => {
    const current = new URL(window.location.href);
    if (!current.searchParams.has("h") && !current.searchParams.has("n")) return;
    current.searchParams.delete("h");
    current.searchParams.delete("n");
    router.replace(`${current.pathname}${current.search}`, { scroll: false });
  }, [router, params]);

  useEffect(() => {
    if (price > 0 && !isReply) track("comparison_opened");
  }, [price, isReply]);

  useEffect(() => {
    if (!isReply || !shareId) return;
    const updated = applyShareReaction(shareId, undefined, senderBand);
    if (updated) track("reaction_received");
  }, [isReply, shareId, senderBand]);

  const reactionFound =
    comparisons != null &&
    Boolean(shareId && comparisons.some((entry) => entry.role === "sent" && entry.shareId === shareId));
  const reactionBanner = !isReply
    ? null
    : comparisons == null
      ? null
      : reactionFound
        ? `Your friend checked what ${formatMoney(price)} costs them.${senderBandLabel ? ` They said ${senderBandLabel}.` : ""}`
        : "Reaction noted on this device when the original share exists here.";

  const wageNum = parseFloat(wage);
  const canReveal = wageNum > 0 && price > 0;
  const revealDisabledReason = !canReveal
    ? wage.trim() === ""
      ? "Enter your hourly take-home rate above to see your hours."
      : "Enter an hourly rate above $0 to see your hours."
    : null;
  const myResult = canReveal
    ? computeRealCost(price, { hourlyWage: wageNum, shiftHours: 8, dinnerCost: 25 })
    : null;

  useEffect(() => {
    canRevealRef.current = canReveal;
  }, [canReveal]);

  useEffect(() => {
    if (isRevealHistoryState(window.history.state) && !canRevealRef.current) {
      window.history.replaceState(clearRevealHistoryState(window.history.state), "", window.location.href);
    }
    const onPopState = (event: PopStateEvent) => {
      const nextRevealed = shouldRevealFromHistoryState(event.state, canRevealRef.current);
      setRevealed(nextRevealed);
      if (!nextRevealed) {
        setShareFeedback(null);
        setActiveShareButton(null);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const onWageChange = (raw: string) => setWageInput(sanitizeDecimalInput(raw));

  const handleReveal = () => {
    if (!myResult) return;
    const safeWage = clampWage(wageNum);
    if (!(safeWage > 0)) return;
    // The visitor's rate stays local: it is recorded as myRate on the
    // comparison entry below. Never write it to realcost:units — that key
    // belongs to this device's owner, and overwriting it would silently
    // replace their saved wage and settings.
    addComparisonEntry({
      price,
      hours: myResult.hours,
      role: "received",
      myRate: safeWage,
      peerBand: senderBand,
      shareId,
    });
    track("recipient_calculation_completed");
    triggerHaptic([8, 30, 12]);
    if (!isRevealHistoryState(window.history.state)) {
      window.history.pushState(buildRevealHistoryState(window.history.state), "", window.location.href);
    }
    setRevealed(true);
  };

  const showShareFeedback = (target: "mine" | "react", feedback: ShareFeedback) => {
    if (buttonTimerRef.current != null) {
      window.clearTimeout(buttonTimerRef.current);
      buttonTimerRef.current = null;
    }
    if (feedbackTimerRef.current != null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setShareFeedback(feedback);
    if (feedback.buttonLabel) {
      setActiveShareButton({ target, label: feedback.buttonLabel });
      buttonTimerRef.current = window.setTimeout(() => {
        setActiveShareButton(null);
        buttonTimerRef.current = null;
      }, 2200);
    } else {
      setActiveShareButton(null);
    }
    if (feedback.status !== "failed") {
      feedbackTimerRef.current = window.setTimeout(() => {
        setShareFeedback(null);
        feedbackTimerRef.current = null;
      }, 6000);
    }
  };

  const handleReact = async () => {
    if (!myResult || !shareId) return;
    const band = hoursToBand(myResult.hours);
    const bandText = bandLabel(band);
    const priceText = formatMoney(price);
    const shareUrl = encodeComparison(window.location.origin, { price }, { shareId, isReply: true, band });
    const text = shareText(priceText, { isReply: true, bandLabel: bandText });
    const result = await shareLink({ title: "I saw your RealCost", text, url: shareUrl });
    if (result === "shared" || result === "copied") {
      setReacted(true);
      track("reaction_sent");
      triggerHaptic([10, 40, 14]);
    }
    showShareFeedback(
      "react",
      formatShareFeedback(result, {
        priceLabel: priceText,
        bandLabel: bandText,
        kind: "reply",
        url: shareUrl,
      })
    );
  };

  const handleShareMine = async (asChallenge = false) => {
    if (!myResult) return;
    track("share_started", { source: "recipient", challenge: asChallenge });
    const band = hoursToBand(myResult.hours);
    const bandText = bandLabel(band);
    const priceText = formatMoney(price);
    const shareUrl = encodeComparison(window.location.origin, { price }, { band });
    const text = shareText(priceText, { challenge: asChallenge, bandLabel: bandText });

    const result = await shareLink({
      title: "Same price. What does it cost you?",
      text,
      url: shareUrl,
    });
    if (result === "shared" || result === "copied") {
      track("recipient_shared", { method: result === "shared" ? "native" : "clipboard" });
      triggerHaptic([10, 40, 14]);
    }
    showShareFeedback(
      "mine",
      formatShareFeedback(result, {
        priceLabel: priceText,
        bandLabel: bandText,
        kind: asChallenge ? "challenge" : "send",
        url: shareUrl,
      })
    );
  };

  if (!decoded) {
    return (
      <main id="main-content" tabIndex={-1} className="screen-shell compare-shell">
        <PageEnter className="w-full max-w-sm flex flex-col items-center gap-6 compare-stage">
          <CompareBrandBar />
          <div className="flex flex-col items-center gap-4 text-center">
            <h1 className="text-[var(--subtle)] text-sm text-center max-w-xs font-normal">
              This link looks broken. Ask them to resend it.
            </h1>
            <Link href="/" className="primary-action pressable">
              Try your own price
            </Link>
          </div>
        </PageEnter>
      </main>
    );
  }

  if (isReply) {
    return (
      <main id="main-content" tabIndex={-1} className="screen-shell compare-shell">
        <PageEnter className="w-full max-w-sm flex flex-col items-center gap-6 compare-stage">
          <CompareBrandBar />
          <div className="w-full flex flex-col items-center gap-4 text-center">
            <h1 className="brand-wordmark text-xl">Reaction received</h1>
            <p className={`text-[var(--muted)] text-sm${reactionBanner ? " reaction-banner" : ""}`}>
              {reactionBanner ?? "Updating your Shared list…"}
            </p>
            <Link href="/feed" className="primary-action pressable w-full">
              Open Shared
            </Link>
            <Link href="/" className="link-action">
              Back to Home
            </Link>
          </div>
        </PageEnter>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex={-1} className="screen-shell compare-shell">
      <PageEnter className="w-full max-w-sm flex flex-col items-center gap-6 compare-ritual compare-stage">
        <CompareBrandBar />
        {!revealed ? (
          <p className="compare-about">
            <span className="compare-about-title">What is RealCost?</span>{" "}
            Turn any price into hours of your work, privately on your device.
          </p>
        ) : null}
        <div className="flex flex-col items-center gap-2 text-center max-w-sm">
          <h1 className="compare-ritual-price tabular-nums">{formatMoney(price)}</h1>
          <p className="text-[var(--muted)] text-sm">What does this cost in hours of your life?</p>
          {senderBandLabel ? (
            <p className="text-[var(--foreground)] text-sm font-medium">
              It cost them{" "}{senderBandLabel}.
            </p>
          ) : null}
          {!revealed ? (
            <>
              <p className="text-[var(--subtle)] text-xs tabular-nums">
                For reference only, at an illustrative ${REFERENCE_HOURLY_WAGE}/hr, this is{" "}
                <span className="font-medium text-[var(--muted)]">
                  {formatHours(benchmarkHoursForPrice(price))}
                </span>
                .
              </p>
              <p className="text-[var(--subtle)] text-xs">{getCompareIntroCopy()}</p>
            </>
          ) : null}
        </div>

        <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {revealed && myResult
            ? `${formatMoney(price)} is ${formatHoursSpoken(myResult.hours)} of your work`
            : ""}
        </span>

        {!revealed ? (
          <div className="flex flex-col gap-3 w-full max-w-sm">
            <div className="money-field">
              <span aria-hidden="true">$</span>
              <input
                autoFocus
                inputMode="decimal"
                placeholder="e.g. 20"
                aria-label="Your hourly take-home rate"
                value={wage}
                onChange={(e) => onWageChange(e.target.value)}
              />
              <span>/ hr</span>
            </div>
            <p className="text-[var(--subtle)] text-xs text-center" style={{ margin: 0 }}>
              Enter your rate to personalize. Your wage stays on this device, never in the link. Links only carry a price and an hours range.
            </p>
            <button
              type="button"
              disabled={!canReveal}
              aria-describedby={revealDisabledReason ? "compare-reveal-hint" : undefined}
              onClick={handleReveal}
              className="primary-action pressable w-full"
            >
              See my hours
            </button>
            {revealDisabledReason ? (
              <p id="compare-reveal-hint" className="field-hint text-center" aria-live="polite">
                {revealDisabledReason}
              </p>
            ) : null}
          </div>
        ) : myResult ? (
          <>
              <div className="compare-ritual-reveal w-full flex flex-col items-center gap-3">
                <span className="hours-display" aria-hidden="true">
                  <span key={formatHours(myResult.hours)} className="result-hours hours-value">
                    {formatHours(myResult.hours)}
                  </span>
                </span>
                <span className="text-[var(--subtle)] text-sm" aria-hidden="true">of your work</span>
                <LifeSpanGloss hours={myResult.hours} className="result-life-span" />
                {senderBandLabel ? (
                  <p className="text-[var(--foreground)] text-sm text-center font-medium">
                    Them: {senderBandLabel} · You: {formatHours(myResult.hours)}
                  </p>
                ) : null}
                {compareVerdict(senderBand, myResult.hours) ? (
                  <p className="text-[var(--foreground)] text-base text-center font-semibold max-w-xs">
                    {compareVerdict(senderBand, myResult.hours)}
                  </p>
                ) : null}
                <p className="text-[var(--muted)] text-sm text-center max-w-xs">{getCompareRevealCopy()}</p>
                <p className="text-[var(--subtle)] text-xs text-center" style={{ margin: 0 }}>
                  Based on your take-home hourly rate. Actual hours and income can vary.
                </p>
              </div>

              <div className="flex flex-col gap-2 w-full">
                <button type="button" onClick={() => void handleShareMine(false)} className="primary-action pressable w-full">
                  <CopyConfirm
                    label={activeShareButton?.target === "mine" ? activeShareButton.label : "Share yours"}
                    labels={["Share yours", "Link copied", "Shared", "Copy failed"]}
                  />
                </button>

                {shareId ? (
                  <button type="button" onClick={() => void handleReact()} className="secondary-action pressable w-full">
                    <CopyConfirm
                      label={
                        activeShareButton?.target === "react"
                          ? activeShareButton.label
                          : reacted
                            ? "Reply sent"
                            : "Tell them I checked"
                      }
                      labels={["Tell them I checked", "Reply copied", "Reply sent", "Copy failed"]}
                    />
                  </button>
                ) : null}

                <ShareFeedbackNote feedback={shareFeedback} />
              </div>

              <details className="w-full text-sm text-[var(--muted)]">
                <summary className="cursor-pointer">Adjust rate or name</summary>
                <div className="flex flex-col gap-2 mt-2">
                  <div className="money-field money-field-compact">
                    <span aria-hidden="true">$</span>
                    <input
                      inputMode="decimal"
                      aria-label="Edit your hourly take-home rate"
                      value={wage}
                      onChange={(e) => onWageChange(e.target.value)}
                    />
                    <span>/ hr</span>
                  </div>
                  <input
                    placeholder="Your name (optional, on-device)"
                    value={myName}
                    onChange={(e) => setMyName(e.target.value)}
                    onBlur={() => {
                      const trimmed = myName.trim();
                      if (trimmed) setName(trimmed);
                    }}
                    className="caption-field"
                  />
                </div>
              </details>

              <Link href="/" className="link-action">
                Try your own price
              </Link>
          </>
        ) : (
          <div className="flex flex-col gap-3 w-full max-w-sm items-center">
            <div className="money-field w-full">
              <span aria-hidden="true">$</span>
              <input
                inputMode="decimal"
                placeholder="e.g. 20"
                aria-label="Edit your hourly take-home rate"
                value={wage}
                onChange={(e) => onWageChange(e.target.value)}
              />
              <span>/ hr</span>
            </div>
            <p className="field-hint text-center" aria-live="polite">
              Enter an hourly rate above $0 to see your hours.
            </p>
            <Link href="/" className="link-action">
              Try your own price
            </Link>
          </div>
        )}
      </PageEnter>
    </main>
  );
}
