"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BrandMarkSvg } from "@/lib/brandMark";

export default function ErrorPage({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main-content" tabIndex={-1} className="screen-shell screen-shell-center">
      <section className="status-card surface-card w-full max-w-sm" role="alert">
        <div className="status-mark" aria-hidden="true">
          <BrandMarkSvg size={52} showBackdrop />
        </div>
        <h1 className="status-title">Something went wrong</h1>
        <p className="status-body">
          RealCost hit an unexpected snag on this screen. Your saved data on this device was not changed.
        </p>
        <div className="status-actions">
          <button
            type="button"
            className="primary-action pressable status-action"
            onClick={() => (retry ?? reset)?.()}
          >
            Try again
          </button>
          <Link href="/" className="secondary-action pressable status-action">
            Go home
          </Link>
        </div>
      </section>
    </main>
  );
}
