"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GA_CHANGE_EVENT,
  GA_DISMISS_KEY,
  GA_REOPEN_EVENT,
  GA_RESET_EVENT,
  gaPageView,
  hasGaConsent,
  loadGa4,
  privacyBlocked,
  readGaConsent,
  requestGaConsentReview,
  writeGaConsent,
  type GaConsent,
} from "@/lib/ga4";

function sessionDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(GA_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export default function AnalyticsConsent() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [existingConsent, setExistingConsent] = useState<GaConsent>(null);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    const evaluate = () => {
      const saved = readGaConsent();
      setExistingConsent(saved);
      setVisible(!privacyBlocked() && saved === null && !sessionDismissed());
    };
    const reopen = () => {
      if (privacyBlocked()) return;
      setExistingConsent(readGaConsent());
      setVisible(true);
    };
    evaluate();
    window.addEventListener(GA_RESET_EVENT, evaluate);
    window.addEventListener(GA_REOPEN_EVENT, reopen);
    return () => {
      window.removeEventListener(GA_RESET_EVENT, evaluate);
      window.removeEventListener(GA_REOPEN_EVENT, reopen);
    };
  }, []);

  useEffect(() => {
    if (!pathname || lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (hasGaConsent()) gaPageView(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Escape closes the banner without clearing or changing any saved choice.
      if (existingConsent === null) {
        try {
          window.sessionStorage.setItem(GA_DISMISS_KEY, "1");
        } catch {
          // ignore
        }
      }
      setVisible(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, existingConsent]);

  if (!visible) return null;

  const accept = () => {
    writeGaConsent("accepted");
    setExistingConsent("accepted");
    setVisible(false);
    loadGa4();
    if (pathname) gaPageView(pathname);
  };

  const decline = () => {
    writeGaConsent("declined");
    setExistingConsent("declined");
    setVisible(false);
  };

  const keepCurrent = () => {
    setVisible(false);
  };

  return (
    <div className="ga-consent" role="region" aria-label="Analytics choice">
      <p className="ga-consent-copy">
        Optional analytics help us see which features get used. Your wage, hours,
        prices, and history never leave this device.{" "}
        <Link href="/legal/privacy">Privacy</Link>
      </p>
      <div className="ga-consent-actions">
        {existingConsent !== null ? (
          <button type="button" className="secondary-action pressable" onClick={keepCurrent}>
            Keep current
          </button>
        ) : null}
        <button type="button" className="secondary-action pressable" onClick={decline}>
          Decline
        </button>
        <button type="button" className="primary-action pressable" onClick={accept}>
          Accept analytics
        </button>
      </div>
    </div>
  );
}

export function AnalyticsChoiceControl() {
  const [consent, setConsent] = useState<GaConsent>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const evaluate = () => {
      setConsent(readGaConsent());
      setBlocked(privacyBlocked());
    };
    evaluate();
    window.addEventListener(GA_RESET_EVENT, evaluate);
    window.addEventListener(GA_CHANGE_EVENT, evaluate);
    return () => {
      window.removeEventListener(GA_RESET_EVENT, evaluate);
      window.removeEventListener(GA_CHANGE_EVENT, evaluate);
    };
  }, []);

  const status = blocked
    ? "Your browser sends a Do Not Track or Global Privacy Control signal, so analytics stays off."
    : consent === "accepted"
      ? "Analytics is on. Wage, hours, prices, and history are never sent."
      : consent === "declined"
        ? "Analytics is off."
        : "No choice saved yet. The banner will ask on your next visit.";

  return (
    <div className="ga-choice">
      <p className="settings-inline-note" aria-live="polite">
        {status}
      </p>
      <button
        type="button"
        className="secondary-action pressable"
        disabled={blocked}
        aria-describedby={blocked ? "ga-choice-dnt-hint" : undefined}
        onClick={() => {
          if (blocked) return;
          requestGaConsentReview();
        }}
      >
        Change analytics choice
      </button>
      {blocked ? (
        <p id="ga-choice-dnt-hint" className="settings-inline-note">
          Disabled while Do Not Track or Global Privacy Control is on in your browser. Turn it off in browser settings to change this choice.
        </p>
      ) : null}
    </div>
  );
}
