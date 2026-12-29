import type { SVGProps } from "react";

type BrandMarkSvgProps = {
  size?: number;
  showBackdrop?: boolean;
} & Omit<SVGProps<SVGSVGElement>, "width" | "height" | "viewBox">;

/**
 * Pure geometric RealCost mark: hourglass + vertical dollar axis inside a clock dial.
 * No text, letters, or SVG gradients so it renders cleanly in browsers and next/og (Satori).
 */
export function BrandMarkSvg({
  size = 512,
  showBackdrop = false,
  ...rest
}: BrandMarkSvgProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      {...rest}
    >
      {showBackdrop ? <rect width="64" height="64" rx="14" fill="#07070b" /> : null}
      <circle cx="32" cy="32" r="24" fill="#0d111f" stroke="#d4b483" strokeWidth="2.8" />
      <line x1="32" y1="11.5" x2="32" y2="14.8" stroke="#d4b483" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="52.5" y1="32" x2="49.2" y2="32" stroke="#d4b483" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="32" y1="52.5" x2="32" y2="49.2" stroke="#d4b483" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="11.5" y1="32" x2="14.8" y2="32" stroke="#d4b483" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="22.5" y1="18.5" x2="41.5" y2="18.5" stroke="#d4b483" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="22.5" y1="45.5" x2="41.5" y2="45.5" stroke="#d4b483" strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M24 18.5 L32 32 L24 45.5 M40 18.5 L32 32 L40 45.5"
        stroke="#d4b483"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polygon points="27.5,21 36.5,21 32,28" fill="#d4b483" fillOpacity="0.35" />
      <polygon points="32,35 26.5,43.5 37.5,43.5" fill="#7aa2ff" />
      <line x1="32" y1="15.5" x2="32" y2="48.5" stroke="#7aa2ff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="32" cy="32" r="2.4" fill="#d4b483" />
    </svg>
  );
}
