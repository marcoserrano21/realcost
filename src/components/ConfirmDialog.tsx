"use client";

import { useEffect, useId, useRef } from "react";
import { trapFocusKeyDown } from "@/lib/focusTrap";

export default function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  destructive = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (open) {
      triggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      wasOpenRef.current = true;
      cancelRef.current?.focus();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          onCancelRef.current();
          return;
        }
        if (e.key === "Tab" && dialogRef.current) {
          trapFocusKeyDown(e, dialogRef.current);
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const trigger = triggerRef.current;
      if (trigger && trigger.isConnected) {
        trigger.focus();
      } else {
        document.getElementById("main-content")?.focus();
      }
      triggerRef.current = null;
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="decision-overlay confirm-overlay" onClick={onCancel}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="decision-sheet confirm-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        <p id={bodyId} className="decision-body">
          {body}
        </p>
        <div className="decision-actions confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="secondary-action pressable decision-action"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`${destructive ? "destructive-action" : "primary-action"} pressable decision-action`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
