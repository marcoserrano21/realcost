import type { ReactNode } from "react";

/** Desktop context rail (>= 1024px); transparent passthrough on mobile/tablet. */
export default function DesktopShell({ children }: { children: ReactNode }) {
  return (
    <div className="desktop-frame">
      <aside className="desktop-context" aria-label="About RealCost">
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
