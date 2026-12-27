"use client";

import { useRef, useState } from "react";
import { formatHours, formatMoney } from "@/lib/calc";
import { downloadShareImage } from "@/lib/shareImage";
import { aspectClassForFormat, type ShareCardFormat } from "@/lib/shareFormats";
import { sharePosterContent } from "@/lib/sharePosterContent";
import { track } from "@/lib/analytics";
import { nextRadioIndex } from "@/lib/rovingRadio";

const FORMAT_OPTIONS: { value: ShareCardFormat; label: string }[] = [
  { value: "poster45", label: "Post" },
  { value: "story916", label: "Story" },
];

/** Share poster. Post and Story show the hours. The price stays on the link. Never both. */
export default function ShareCard({
  price = 0,
  hours = 0,
  variant = "standard",
}: {
  price?: number;
  hours?: number;
  variant?: "standard" | "hoursKept";
}) {
  const cardRef = useRef<HTMLElement>(null);
  const formatRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [saving, setSaving] = useState(false);
  const [format, setFormat] = useState<ShareCardFormat>("poster45");
  const activeFormat: ShareCardFormat = variant === "hoursKept" ? "poster45" : format;
  const thumbIndex = activeFormat === "story916" ? 1 : 0;
  const content = sharePosterContent({ price, hours, variant }, { formatMoney, formatHours });

  const saveImage = async () => {
    setSaving(true);
    track("share_image_started", { format: activeFormat, variant });
    try {
      const ok = await downloadShareImage({
        price,
        hours,
        format: activeFormat,
        variant,
      });
      if (ok) track("share_image_completed", { format: activeFormat, variant });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="share-poster-wrap w-full max-w-sm">
      {variant !== "hoursKept" ? (
        <div className="share-format-pill" role="radiogroup" aria-label="Share image format">
          <span
            className="share-format-pill-thumb"
            style={{ transform: `translateX(${thumbIndex * 100}%)` }}
            aria-hidden="true"
          />
          {FORMAT_OPTIONS.map((option, index) => {
            const active = format === option.value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  formatRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                className={`share-format-pill-option pressable${active ? " is-active" : ""}`}
                onClick={() => setFormat(option.value)}
                onKeyDown={(e) => {
                  const next = nextRadioIndex(e.key, index, FORMAT_OPTIONS.length);
                  if (next == null) return;
                  e.preventDefault();
                  setFormat(FORMAT_OPTIONS[next].value);
                  formatRefs.current[next]?.focus();
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}
      <article
        ref={cardRef}
        className={`share-card ${aspectClassForFormat(activeFormat)}${
          variant === "hoursKept" ? " share-card-hours-kept" : ""
        }`}
        aria-label="Shareable RealCost card"
      >
        <div className="share-card-glow" aria-hidden="true" />
        <div className="share-card-grain" aria-hidden="true" />

        <header className="share-card-top">
          <p className="share-card-brand">{content.brand}</p>
          <span />
        </header>

        <div className="share-card-hero">
          <p className="share-card-hours">{content.hoursLine ?? content.priceLine}</p>
          {content.caption ? <p className="share-card-of-work">{content.caption}</p> : null}
          <div className="share-card-rule" aria-hidden="true" />
        </div>

        <footer className="share-card-foot">
          {variant === "hoursKept" ? (
            <p className="share-card-tagline">{content.tagline[0]}</p>
          ) : (
            <p className="share-card-tagline">
              {content.tagline[0]}
              <br />
              {content.tagline[1]}
            </p>
          )}
          <p className="share-card-cta">{content.cta}</p>
        </footer>
      </article>
      <button type="button" className="secondary-action pressable share-save-image" onClick={() => void saveImage()} disabled={saving}>
        {saving ? "Preparing…" : "Save / share image"}
      </button>
    </div>
  );
}
