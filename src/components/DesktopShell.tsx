"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Desktop context rail (>= 1024px); hidden from layout and AX tree on mobile/tablet. */
export default function DesktopShell({ children }: { children: ReactNode }) {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <div className="desktop-frame">
      <aside
        className="desktop-context"
        aria-label="About RealCost"
        hidden={!isDesktop}
        aria-hidden={!isDesktop || undefined}
      >
        <div className="desktop-context-inner">
          <p className="desktop-context-eyebrow">Same dollars. Different life.</p>
          <p className="brand-wordmark desktop-context-brand">RealCost</p>
          <p className="desktop-context-value">
            Turn any price into hours of your life, then see what the same price costs someone else.
          </p>
          <div className="desktop-context-rule" aria-hidden="true" />
          <p className="desktop-context-privacy">
            <span className="privacy-dot" aria-hidden="true" />
            <span>
              Private by default. No account, no bank link, and your hourly rate stays on this device.
            </span>
          </p>
        </div>
      </aside>
      <div className="desktop-frame-app">{children}</div>
    </div>
  );
}
