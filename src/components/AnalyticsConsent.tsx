"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GA_DISMISS_KEY,
  GA_RESET_EVENT,
  clearGaConsent,
  gaPageView,
  hasGaConsent,
  loadGa4,
  privacyBlocked,
  readGaConsent,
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
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    const evaluate = () => {
      setVisible(!privacyBlocked() && readGaConsent() === null && !sessionDismissed());
    };
    evaluate();
    window.addEventListener(GA_RESET_EVENT, evaluate);
    return () => window.removeEventListener(GA_RESET_EVENT, evaluate);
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
      // Escape dismisses for this session only. It never stores a decline.
      try {
        window.sessionStorage.setItem(GA_DISMISS_KEY, "1");
      } catch {
        // ignore
      }
      setVisible(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  if (!visible) return null;

  const accept = () => {
    writeGaConsent("accepted");
    setVisible(false);
    loadGa4();
    if (pathname) gaPageView(pathname);
  };

  const decline = () => {
    writeGaConsent("declined");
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
    return () => window.removeEventListener(GA_RESET_EVENT, evaluate);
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
        onClick={() => {
          clearGaConsent();
          setConsent(null);
        }}
      >
        Change analytics choice
      </button>
    </div>
  );
}
