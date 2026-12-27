"use client";

import type { ShareFeedback } from "@/lib/shareFeedback";

export default function ShareFeedbackNote({
  feedback,
}: {
  feedback: ShareFeedback | null;
}) {
  if (!feedback) return null;

  return (
    <div
      className={`share-feedback share-feedback-${feedback.tone}`}
      role="status"
      aria-live="polite"
    >
      <p className="share-feedback-text">{feedback.message}</p>
      {feedback.fallbackUrl ? (
        <input
          type="text"
          readOnly
          value={feedback.fallbackUrl}
          aria-label="Share link to copy manually"
          className="text-field text-field-compact share-fallback-url"
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
      ) : null}
    </div>
  );
}
