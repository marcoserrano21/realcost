"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatHours, formatLifeSpan, formatMoney } from "@/lib/calc";
import { updateLogChoice, deleteLogEntry } from "@/lib/storage";
import type { Choice, LogEntry } from "@/lib/storage";
import { getHistoryEmptyCopy } from "@/lib/copy";
import { CHOICE_ICONS, TrashIcon } from "@/components/icons";
import { getLegacyCategoryDisplay } from "@/lib/personalizationOptions";
import PageEnter from "@/components/PageEnter";
import ScreenHeader from "@/components/ScreenHeader";
import TappableExpandCard from "@/components/TappableExpandCard";
import ConfirmDialog from "@/components/ConfirmDialog";
import BounceLoader from "@/components/BounceLoader";
import { track } from "@/lib/analytics";
import { sumHistory } from "@/lib/historyTotals";
import { useDecisionLog, useUnits } from "@/lib/useLocalData";

const EDIT_CHOICES: { value: Choice; label: string }[] = [
  { value: "bought", label: "Bought" },
  { value: "thinking", label: "Thinking" },
  { value: "skipped", label: "Skipped" },
];

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function choiceLabel(choice: Choice): string {
  if (choice === "bought") return "Bought it";
  if (choice === "thinking") return "Still thinking";
  return "Skipped it";
}

export default function HistoryPage() {
  const units = useUnits();
  const log = useDecisionLog();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LogEntry | null>(null);

  const sorted = useMemo(() => [...log].sort((a, b) => b.timestamp - a.timestamp), [log]);
  const sessionTotal = useMemo(() => sumHistory(sorted), [sorted]);

  const handleUpdateChoice = (id: string, choice: Choice) => {
    updateLogChoice(id, choice);
    track("decision_updated", { choice });
    setEditingId(null);
  };

  const confirmDeleteEntry = () => {
    if (!pendingDelete) return;
    deleteLogEntry(pendingDelete.id);
    track("decision_deleted", { choice: pendingDelete.choice });
    setPendingDelete(null);
    setEditingId(null);
  };

  if (units === undefined) {
    return (
      <main className="screen-shell">
        <BounceLoader label="Loading History" />
      </main>
    );
  }

  if (units === null) {
    return (
      <main className="screen-shell screen-shell-center text-center">
        <p className="text-[var(--muted)] text-sm max-w-xs">
          Finish setting up RealCost first.{" "}
          <Link href="/" className="link-action">
            Go to Home
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main className="screen-shell">
      <PageEnter className="w-full max-w-sm flex flex-col gap-4 items-center">
        <ScreenHeader title="History" />

        {log.length === 0 ? (
          <div className="w-full flex flex-col gap-3">
            <p className="text-sm text-[var(--muted)] surface-card text-center">{getHistoryEmptyCopy()}</p>
            <Link href="/" className="primary-action pressable w-full text-center">
              Check a price on Home
            </Link>
          </div>
        ) : (
          <>
            {sessionTotal.count > 0 ? (
              <div className="history-session-total w-full" aria-live="polite">
                <span className="history-session-label">Session total</span>
                <strong className="tabular-nums">{formatMoney(sessionTotal.price)}</strong>
                <span className="text-xs text-[var(--subtle)] tabular-nums">
                  {(() => {
                    const gloss = formatLifeSpan(sessionTotal.hours);
                    return `${formatHours(sessionTotal.hours)}${gloss ? ` · ${gloss}` : ""} · ${sessionTotal.count} decision${
                      sessionTotal.count === 1 ? "" : "s"
                    }`;
                  })()}
                </span>
              </div>
            ) : null}

            <div className="w-full flex flex-col gap-3">
              {sorted.map((entry, index) => {
                const Icon = CHOICE_ICONS[entry.choice];
                const isEditing = editingId === entry.id;
                const legacyCategory = getLegacyCategoryDisplay(entry);
                return (
                  <TappableExpandCard
                    key={entry.id}
                    open={isEditing}
                    onToggle={() => {
                      setEditingId(isEditing ? null : entry.id);
                    }}
                    ariaLabel={`${formatMoney(entry.price)}, ${choiceLabel(entry.choice)}. Tap to change decision.`}
                    className="history-item history-item-tappable"
                    style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                  >
                    <div className={`history-icon history-icon-${entry.choice}`} aria-hidden="true">
                      <Icon />
                    </div>
                    <div className="history-item-body">
                      <div className="feed-item-row">
                        <span className="text-[var(--foreground)] font-medium tabular-nums">{formatMoney(entry.price)}</span>
                        <span className="text-xs text-[var(--subtle)]">{formatDate(entry.timestamp)}</span>
                      </div>
                      <p className="text-sm text-[var(--muted)]">
                        {formatHours(entry.hours)} of work · {choiceLabel(entry.choice)}
                      </p>
                      {legacyCategory ? (
                        <p className="text-xs text-[var(--champagne)] mt-1">{legacyCategory}</p>
                      ) : null}

                      <div
                        className={`history-edit-panel${isEditing ? " is-open" : ""}`}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <div className="history-edit-inner" role="group" aria-label="Update decision">
                          <div className="history-edit-choices">
                            {EDIT_CHOICES.map((option, chipIndex) => (
                              <button
                                key={option.value}
                                type="button"
                                className={`chip chip-compact pressable edit-stagger${entry.choice === option.value ? " chip-selected" : ""}`}
                                style={{ ["--stagger-i" as string]: chipIndex }}
                                aria-pressed={entry.choice === option.value}
                                onClick={() => handleUpdateChoice(entry.id, option.value)}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>

                          <div
                            className="history-row-actions edit-stagger"
                            style={{ ["--stagger-i" as string]: EDIT_CHOICES.length }}
                          >
                            <button
                              type="button"
                              className="history-delete-icon pressable"
                              aria-label="Delete this decision"
                              title="Delete"
                              onClick={() => setPendingDelete(entry)}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </TappableExpandCard>
                );
              })}
            </div>
          </>
        )}
      </PageEnter>
      <ConfirmDialog
        open={pendingDelete != null}
        title="Delete this decision?"
        body={
          pendingDelete
            ? `Remove ${formatMoney(pendingDelete.price)} · ${choiceLabel(pendingDelete.choice)} from ${formatDate(pendingDelete.timestamp)}. This can’t be undone.`
            : "This can’t be undone."
        }
        confirmLabel="Delete"
        onConfirm={confirmDeleteEntry}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
