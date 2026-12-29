import type { Metadata } from "next";
import Link from "next/link";
import { BrandMarkSvg } from "@/lib/brandMark";

export const metadata: Metadata = {
  title: "Page not found | RealCost",
  description: "That page does not exist on RealCost.",
};

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="screen-shell screen-shell-center">
      <section className="status-card surface-card w-full max-w-sm">
        <div className="status-mark" aria-hidden="true">
          <BrandMarkSvg size={52} showBackdrop />
        </div>
        <p className="page-kicker">404</p>
        <h1 className="status-title">Oops, that page does not exist</h1>
        <p className="status-body">
          The link may be outdated or mistyped. Your saved rate and history stay untouched on this device.
        </p>
        <div className="status-actions">
          <Link href="/" className="primary-action pressable status-action">
            Back to RealCost
          </Link>
        </div>
      </section>
    </main>
  );
}
