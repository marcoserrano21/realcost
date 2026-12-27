/**
 * Consent-gated Google Analytics 4 for RealCost.
 *
 * Hard privacy rules, test-enforced in src/tests/ga4-consent.test.ts:
 * - The Google tag loads ONLY after the visitor accepts. Decline, no choice,
 *   Do Not Track, or Global Privacy Control means no tag, no events.
 * - Wage, hours, price, name, and every other personal or financial value
 *   never go to GA4. Events reuse the allowlisted, sanitized props from
 *   analyticsProps.ts, where numeric strings are dropped entirely.
 * - Pageviews send pathname only. Share links carry a price plus an hours
 *   range in the query string, so query and hash are stripped before any
 *   page_location or page_path reaches Google.
 */

export const GA_MEASUREMENT_ID = "G-W7ZDV63TBF";
export const GA_CONSENT_KEY = "realcost:ga-consent";
export const GA_DISMISS_KEY = "realcost:ga-dismissed";
export const GA_RESET_EVENT = "realcost:ga-consent-reset";
export const GA_REOPEN_EVENT = "realcost:ga-consent-reopen";
export const GA_CHANGE_EVENT = "realcost:ga-consent-change";

export type GaConsent = "accepted" | "declined" | null;

type PrivacyNavigator = {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
};

export function privacyBlocked(nav?: PrivacyNavigator): boolean {
  const n =
    nav ?? (typeof navigator !== "undefined" ? (navigator as PrivacyNavigator) : undefined);
  if (!n) return false;
  return n.doNotTrack === "1" || n.globalPrivacyControl === true;
}

/** Pathname only: strips query (share price/hours) and hash. */
export function safePagePath(input: string): string {
  try {
    const url = new URL(input, "https://realcost.invalid");
    return url.pathname || "/";
  } catch {
    const path = input.split(/[?#]/)[0];
    return path.startsWith("/") ? path : "/";
  }
}

export function readGaConsent(): GaConsent {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(GA_CONSENT_KEY);
    return value === "accepted" || value === "declined" ? value : null;
  } catch {
    return null;
  }
}

export function writeGaConsent(value: Exclude<GaConsent, null>) {
  try {
    window.localStorage.setItem(GA_CONSENT_KEY, value);
  } catch {
    // private mode / quota: choice applies to this page only
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GA_CHANGE_EVENT));
  }
}

/**
 * Reopen the analytics choice banner without clearing the visitor's saved choice.
 * Under DNT/GPC, returns "blocked" and changes nothing.
 */
export function requestGaConsentReview(
  nav?: PrivacyNavigator,
  opts?: {
    session?: Pick<Storage, "removeItem"> | null;
    dispatch?: (eventName: string) => void;
  }
): "reopened" | "blocked" {
  if (privacyBlocked(nav)) return "blocked";
  const session =
    opts && "session" in opts
      ? opts.session
      : typeof window !== "undefined"
        ? (() => {
            try {
              return window.sessionStorage;
            } catch {
              return null;
            }
          })()
        : null;
  try {
    session?.removeItem(GA_DISMISS_KEY);
  } catch {
    // ignore
  }
  if (opts?.dispatch) {
    opts.dispatch(GA_REOPEN_EVENT);
  } else if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GA_REOPEN_EVENT));
  }
  return "reopened";
}

export function clearGaConsent() {
  try {
    window.localStorage.removeItem(GA_CONSENT_KEY);
    window.sessionStorage.removeItem(GA_DISMISS_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(GA_RESET_EVENT));
}

export function hasGaConsent(): boolean {
  return !privacyBlocked() && readGaConsent() === "accepted";
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let loadStarted = false;

export function loadGa4() {
  if (typeof window === "undefined" || loadStarted || !hasGaConsent()) return;
  loadStarted = true;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag =
    window.gtag ??
    function gtag() {
      // gtag.js only processes `arguments` objects (Google's official
      // snippet form). Pushing a rest-parameter array is silently dropped,
      // so no collect request is ever sent. Do not "modernize" this.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);
}

export function gaPageView(pathname: string) {
  if (!hasGaConsent()) return;
  loadGa4();
  const path = safePagePath(pathname);
  window.gtag?.("event", "page_view", {
    page_path: path,
    page_location: `${window.location.origin}${path}`,
    page_title: document.title,
  });
}

/** Props must already be allowlist-sanitized (see analyticsProps.ts). */
export function gaEvent(
  event: string,
  props?: Record<string, string | boolean>
) {
  if (!hasGaConsent()) return;
  loadGa4();
  window.gtag?.("event", event, props ?? {});
}
