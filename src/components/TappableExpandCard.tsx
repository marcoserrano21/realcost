"use client";

import { useId, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";

const INTERACTIVE_SELECTOR = "button, a, input, select, textarea, label, [data-expand-panel]";

/** Shared expandable card shell for History / Shared expand-to-edit.
 * Container is not a button role so nested interactive controls stay exposed to AT.
 */
export default function TappableExpandCard({
  open,
  onToggle,
  ariaLabel,
  panelId,
  leading,
  summary,
  panelInnerClassName = "",
  panelInnerProps,
  className = "",
  style,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  ariaLabel: string;
  panelId?: string;
  leading?: ReactNode;
  summary: ReactNode;
  panelInnerClassName?: string;
  panelInnerProps?: HTMLAttributes<HTMLDivElement>;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const autoPanelId = useId();
  const resolvedPanelId = panelId ?? autoPanelId;

  const handleContainerClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) return;
    onToggle();
  };

  return (
    <div
      className={`surface-card tappable-expand-card${open ? " is-open" : ""}${className ? ` ${className}` : ""}`}
      style={style}
      onClick={handleContainerClick}
    >
      {leading}
      <div className="tappable-expand-content">
        <button
          type="button"
          className="tappable-expand-trigger"
          aria-expanded={open}
          aria-controls={resolvedPanelId}
          aria-label={ariaLabel}
          onClick={onToggle}
        >
          {summary}
        </button>
        <div
          id={resolvedPanelId}
          data-expand-panel="true"
          className={`history-edit-panel${open ? " is-open" : ""}`}
          inert={!open || undefined}
        >
          <div
            className={`history-edit-inner${panelInnerClassName ? ` ${panelInnerClassName}` : ""}`}
            {...panelInnerProps}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
