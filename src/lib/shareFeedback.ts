import type { ShareLinkResult } from "./nativeShare";

export type ShareActionKind = "send" | "challenge" | "reply" | "reshare";

export type ShareFeedback = {
  status: ShareLinkResult;
  tone: "success" | "neutral" | "error";
  buttonLabel: string;
  message: string;
  fallbackUrl?: string;
};

/**
 * Build guaranteed, privacy-honest feedback for every share outcome.
 * Only references formatted price and hours band — never wage or exact hours.
 */
export function formatShareFeedback(
  result: ShareLinkResult,
  options: {
    priceLabel: string;
    bandLabel?: string;
    kind: ShareActionKind;
    url?: string;
  }
): ShareFeedback {
  const contents = options.bandLabel
    ? `${options.priceLabel} and ${options.bandLabel}, never your wage`
    : `${options.priceLabel} and an hours range, never your wage`;

  if (result === "copied") {
    if (options.kind === "challenge") {
      return {
        status: result,
        tone: "success",
        buttonLabel: "Challenge copied",
        message: `Challenge link copied — carries ${contents}. Added to Shared as pending.`,
      };
    }
    if (options.kind === "reply") {
      return {
        status: result,
        tone: "success",
        buttonLabel: "Reply copied",
        message: `Reply link copied — carries ${contents}.`,
      };
    }
    return {
      status: result,
      tone: "success",
      buttonLabel: "Link copied",
      message: `Link copied — carries ${contents}.`,
    };
  }

  if (result === "shared") {
    if (options.kind === "challenge") {
      return {
        status: result,
        tone: "success",
        buttonLabel: "Challenge shared",
        message: `Challenge shared — carries ${contents}. Added to Shared as pending.`,
      };
    }
    if (options.kind === "reply") {
      return {
        status: result,
        tone: "success",
        buttonLabel: "Reply sent",
        message: `Reply shared — carries ${contents}.`,
      };
    }
    return {
      status: result,
      tone: "success",
      buttonLabel: "Shared",
      message: `Link shared — carries ${contents}.`,
    };
  }

  if (result === "cancelled") {
    return {
      status: result,
      tone: "neutral",
      buttonLabel: "",
      message: "Share cancelled — nothing was sent or copied.",
    };
  }

  return {
    status: result,
    tone: "error",
    buttonLabel: "Copy failed",
    message: `Couldn’t copy automatically in this browser. Copy the link below — it carries ${contents}.`,
    fallbackUrl: options.url,
  };
}
