"use client";

import { useEffect, useMemo, useRef, useState, Fragment } from "react";
import Link from "next/link";
import { formatHours, formatMoney } from "@/lib/calc";
import {
  deleteComparisonEntry,
  updateComparisonEntry,
} from "@/lib/storage";
import type { ComparisonEntry } from "@/lib/storage";
import {
  EMPTY_COMPARISONS,
  useComparisonLog,
  usePersonalization,
  useUnits,
} from "@/lib/useLocalData";
import { getFeedEmptyCopy } from "@/lib/copy";
import { bandLabel, encodeComparison, hoursToBand, shareText } from "@/lib/sharing";
import { shareLink } from "@/lib/nativeShare";
import { formatShareFeedback, type ShareFeedback } from "@/lib/shareFeedback";
import { clearCardNoteDraft, getCardNoteDraft, setCardNoteDraft } from "@/lib/sharedNotes";
import { track } from "@/lib/analytics";
import PageEnter from "@/components/PageEnter";
import ScreenHeader from "@/components/ScreenHeader";
import TappableExpandCard from "@/components/TappableExpandCard";
import ConfirmDialog from "@/components/ConfirmDialog";
import BounceLoader from "@/components/BounceLoader";
import CopyConfirm from "@/components/CopyConfirm";
import ShareFeedbackNote from "@/components/ShareFeedbackNote";
import { TrashIcon } from "@/components/icons";

const PAGE_SIZE = 10;

type SharedSectionKey = "waiting" | "seen" | "received";

const SECTION_META: Record<SharedSectionKey, { title: string; emptyHint?: string }> = {
  waiting: { title: "Challenge pending", emptyHint: "Nothing waiting. Challenge a friend from Home." },
  seen: { title: "Seen / replied", emptyHint: "No replies yet." },
  received: { title: "Received" },
};

function relativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

function SharedCard({
  entry,
  index,
  isEditing,
  editNote,
  reshareFeedback,
  reshareButtonLabel,
  onToggle,
  onEditNote,
  onSave,
  onReshare,
  onDelete,
}: {
  entry: ComparisonEntry;
  index: number;
  isEditing: boolean;
  editNote: string;
  reshareFeedback: ShareFeedback | null;
  reshareButtonLabel: string;
  onToggle: () => void;
  onEditNote: (value: string) => void;
  onSave: () => void;
  onReshare: () => void;
  onDelete: () => void;
}) {
  const peerLabel =
    entry.peerName && entry.peerName !== "They" ? entry.peerName : null;

  return (
    <TappableExpandCard
      open={isEditing}
      onToggle={onToggle}
      ariaLabel={`${formatMoney(entry.price)} share. Tap to add a note.`}
      className="feed-item feed-item-tappable feed-item-compact"
      style={{ animationDelay: `${Math.min(index, 8) * 55}ms` }}
    >
      <div className="feed-item-row">
        <span className={`role-badge role-badge-${entry.role}`}>
          {entry.role === "sent" ? "Sent" : "Received"}
        </span>
        <span className="text-xs text-[var(--subtle)]">{relativeTime(entry.timestamp)}</span>
      </div>
      {entry.role === "sent" && entry.seenAt ? (
        <p className="text-xs text-[var(--success)] mt-1">
          Seen
          {entry.peerBand
            ? ` · they said ${bandLabel(entry.peerBand)}`
            : entry.peerHours != null
              ? ` · they said ${formatHours(entry.peerHours)}`
              : ""}
          {peerLabel ? ` · ${peerLabel}` : ""}
        </p>
      ) : entry.role === "sent" ? (
        <p className="text-xs text-[var(--action)] mt-1">
          Challenge pending{peerLabel ? ` · ${peerLabel}` : ""}
        </p>
      ) : peerLabel ? (
        <p className="text-xs text-[var(--muted)] mt-1">From {peerLabel}</p>
      ) : null}
      <div className="feed-item-row">
        <span className="text-[var(--foreground)] font-medium tabular-nums money-clip">
          {formatMoney(entry.price)}
        </span>
        <span className="text-[var(--muted)] text-sm tabular-nums hours-clip">
          {formatHours(entry.hours)} of work
        </span>
      </div>
      {entry.role === "received" && entry.myRate != null && entry.myRate > 0 ? (
        <p className="text-xs text-[var(--champagne)] mt-1 tabular-nums">
          You entered {formatMoney(entry.myRate)}/hr
        </p>
      ) : null}
      {entry.note ? <p className="text-xs text-[var(--champagne)] mt-1">{entry.note}</p> : null}
      {entry.role === "received" && (entry.peerBand || entry.peerHours !== undefined) && (
        <p className="text-xs text-[var(--subtle)] mt-1">
          {peerLabel ? `${peerLabel} said` : "They said"}{" "}
          {entry.peerBand ? bandLabel(entry.peerBand) : formatHours(entry.peerHours ?? 0)}. You said{" "}
          {formatHours(entry.hours)}.
        </p>
      )}
      <div
        className={`history-edit-panel${isEditing ? " is-open" : ""}`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="history-edit-inner feed-edit-panel feed-edit-panel-compact">
          {entry.role === "received" && entry.myRate != null && entry.myRate > 0 ? (
            <div className="edit-stagger" style={{ ["--stagger-i" as string]: 0 }}>
              <p className="settings-inline-note" style={{ margin: 0 }}>
                Your rate on this device:{" "}
                <span className="tabular-nums text-[var(--champagne)]">{formatMoney(entry.myRate)}/hr</span>
                . Never shared in links.
              </p>
            </div>
          ) : null}
          <div
            className="edit-stagger"
            style={{
              ["--stagger-i" as string]:
                entry.role === "received" && entry.myRate != null && entry.myRate > 0 ? 1 : 0,
            }}
          >
            <label className="field-label" htmlFor={`edit-note-${entry.id}`}>
              Note <span style={{ color: "var(--subtle)", fontWeight: 400 }}>(optional)</span>
            </label>
            <input
              id={`edit-note-${entry.id}`}
              className="text-field text-field-compact"
              placeholder="e.g. weekend trip"
              value={editNote}
              onChange={(e) => onEditNote(e.target.value)}
              maxLength={80}
            />
          </div>
          <div
            className="edit-stagger feed-edit-actions feed-edit-actions-icons"
            style={{
              ["--stagger-i" as string]:
                entry.role === "received" && entry.myRate != null && entry.myRate > 0 ? 2 : 1,
            }}
          >
            <button type="button" className="primary-action pressable" onClick={onSave}>
              Save
            </button>
            <button type="button" className="secondary-action pressable" onClick={onReshare}>
              <CopyConfirm
                label={reshareButtonLabel || "Reshare"}
                labels={["Reshare", "Link copied", "Shared", "Copy failed"]}
              />
            </button>
            <button
              type="button"
              className="history-delete-icon pressable"
              aria-label="Delete this share"
              title="Delete"
              onClick={onDelete}
            >
              <TrashIcon />
            </button>
          </div>
          {reshareFeedback ? (
            <div
              className="edit-stagger"
              style={{
                ["--stagger-i" as string]:
                  entry.role === "received" && entry.myRate != null && entry.myRate > 0 ? 3 : 2,
              }}
            >
              <ShareFeedbackNote feedback={reshareFeedback} />
            </div>
          ) : null}
        </div>
      </div>
    </TappableExpandCard>
  );
}

export default function FeedPage() {
  const units = useUnits();
  const tone = usePersonalization().tone;
  const log = useComparisonLog() ?? EMPTY_COMPARISONS;
  const [reshareState, setReshareState] = useState<{
    entryId: string;
    feedback: ShareFeedback;
    buttonActive: boolean;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const buttonTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (buttonTimerRef.current != null) window.clearTimeout(buttonTimerRef.current);
      if (feedbackTimerRef.current != null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);
  const pageKey = String(log.length);
  const [paging, setPaging] = useState({ key: pageKey, page: 0 });
  const page = paging.key === pageKey ? paging.page : 0;
  const setPage = (update: number | ((current: number) => number)) => {
    setPaging((prev) => {
      const current = prev.key === pageKey ? prev.page : 0;
      const next = typeof update === "function" ? update(current) : update;
      return { key: pageKey, page: next };
    });
  };

  const sorted = useMemo(() => [...log].sort((a, b) => b.timestamp - a.timestamp), [log]);
  const waiting = useMemo(
    () => sorted.filter((e) => e.role === "sent" && !e.seenAt),
    [sorted]
  );
  const seen = useMemo(
    () => sorted.filter((e) => e.role === "sent" && Boolean(e.seenAt)),
    [sorted]
  );
  const received = useMemo(() => sorted.filter((e) => e.role === "received"), [sorted]);

  const flat = useMemo(
    () => [
      ...waiting.map((entry) => ({ section: "waiting" as const, entry })),
      ...seen.map((entry) => ({ section: "seen" as const, entry })),
      ...received.map((entry) => ({ section: "received" as const, entry })),
    ],
    [waiting, seen, received]
  );

  const pageCount = Math.max(1, Math.ceil(flat.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);

  const pageSections = useMemo(() => {
    const pageItems = flat.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
    const groups: { key: SharedSectionKey; entries: ComparisonEntry[] }[] = [];
    for (const item of pageItems) {
      const last = groups[groups.length - 1];
      if (last && last.key === item.section) {
        last.entries.push(item.entry);
      } else {
        groups.push({ key: item.section, entries: [item.entry] });
      }
    }
    return groups;
  }, [flat, safePage]);

  if (units === undefined) {
    return (
      <main className="screen-shell">
        <BounceLoader label="Loading Shared" />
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

  const openEdit = (entry: ComparisonEntry) => {
    setEditingId((current) => (current === entry.id ? null : entry.id));
  };

  const handleSaveEdit = (entry: ComparisonEntry) => {
    const note = getCardNoteDraft(draftNotes, entry.id, entry.note).trim() || undefined;
    updateComparisonEntry(entry.id, { note });
    track("comparison_updated", { role: entry.role });
    setDraftNotes((prev) => clearCardNoteDraft(prev, entry.id));
    setEditingId(null);
  };

  const confirmDelete = () => {
    if (!pendingDeleteId) return;
    deleteComparisonEntry(pendingDeleteId);
    setDraftNotes((prev) => clearCardNoteDraft(prev, pendingDeleteId));
    setPendingDeleteId(null);
    setEditingId(null);
  };

  const handleReshare = async (entry: ComparisonEntry) => {
    const band = hoursToBand(entry.hours);
    const bandText = bandLabel(band);
    const priceText = formatMoney(entry.price);
    const shareUrl = encodeComparison(
      window.location.origin,
      { price: entry.price },
      { shareId: entry.shareId, band }
    );
    const text = shareText(priceText, { bandLabel: bandText });
    const result = await shareLink({
      title: "What does this actually cost you?",
      text,
      url: shareUrl,
    });
    const feedback = formatShareFeedback(result, {
      priceLabel: priceText,
      bandLabel: bandText,
      kind: "reshare",
      url: shareUrl,
    });
    if (buttonTimerRef.current != null) {
      window.clearTimeout(buttonTimerRef.current);
      buttonTimerRef.current = null;
    }
    if (feedbackTimerRef.current != null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setReshareState({
      entryId: entry.id,
      feedback,
      buttonActive: Boolean(feedback.buttonLabel),
    });
    if (feedback.buttonLabel) {
      buttonTimerRef.current = window.setTimeout(() => {
        setReshareState((prev) =>
          prev && prev.entryId === entry.id ? { ...prev, buttonActive: false } : prev
        );
        buttonTimerRef.current = null;
      }, 2200);
    }
    if (result !== "failed") {
      feedbackTimerRef.current = window.setTimeout(() => {
        setReshareState((prev) => (prev && prev.entryId === entry.id ? null : prev));
        feedbackTimerRef.current = null;
      }, 6000);
    }
  };

  const renderSection = (
    sectionKey: SharedSectionKey,
    entries: ComparisonEntry[],
    options?: { showEmpty?: boolean; countOverride?: number }
  ) => {
    const meta = SECTION_META[sectionKey];
    const showEmpty = Boolean(options?.showEmpty && entries.length === 0 && meta.emptyHint);
    const count = options?.countOverride ?? entries.length;
    return (
      <div className="shared-section w-full flex flex-col gap-3">
        <div className="feed-item-row">
          <h2 className="field-label" style={{ margin: 0 }}>
            {meta.title}
          </h2>
          {count > 0 ? (
            <span className="text-xs text-[var(--subtle)] tabular-nums">{count}</span>
          ) : null}
        </div>
        {showEmpty ? (
          <p className="text-xs text-[var(--subtle)] shared-section-empty">{meta.emptyHint}</p>
        ) : (
          entries.map((entry, index) => (
            <SharedCard
              key={entry.id}
              entry={entry}
              index={index}
              isEditing={editingId === entry.id}
              editNote={getCardNoteDraft(draftNotes, entry.id, entry.note)}
              reshareFeedback={reshareState?.entryId === entry.id ? reshareState.feedback : null}
              reshareButtonLabel={
                reshareState?.entryId === entry.id && reshareState.buttonActive
                  ? reshareState.feedback.buttonLabel
                  : ""
              }
              onToggle={() => openEdit(entry)}
              onEditNote={(value) =>
                setDraftNotes((prev) => setCardNoteDraft(prev, entry.id, value))
              }
              onSave={() => handleSaveEdit(entry)}
              onReshare={() => void handleReshare(entry)}
              onDelete={() => setPendingDeleteId(entry.id)}
            />
          ))
        )}
      </div>
    );
  };

  return (
    <main className="screen-shell">
      <PageEnter className="w-full max-w-sm flex flex-col gap-5 items-center">
        <ScreenHeader title="Shared" kicker="Prices you sent, and replies you open here." />

        <div className="shared-honesty surface-card w-full">
          <p>How this works: a link carries the price and an hours range, like about 3 to 5 hours. Never your wage or exact hours. Your friend works out their own number on their device. When they send a reply link and you open it here, this list updates on this device only. Your wage and history do not sync to a server.</p>
        </div>

        {sorted.length === 0 ? (
          <div className="w-full flex flex-col gap-3">
            <p className="text-sm text-[var(--muted)] surface-card text-center">{getFeedEmptyCopy(tone)}</p>
            <Link href="/" className="primary-action pressable w-full text-center">
              Send a price from Home
            </Link>
          </div>
        ) : (
          <>
            {safePage === 0 && waiting.length === 0 ? (
              <Fragment key="waiting-empty">
                {renderSection("waiting", [], { showEmpty: true, countOverride: 0 })}
              </Fragment>
            ) : null}
            {safePage === 0 && seen.length === 0 ? (
              <Fragment key="seen-empty">
                {renderSection("seen", [], { showEmpty: true, countOverride: 0 })}
              </Fragment>
            ) : null}
            {pageSections.map((group) => (
              <Fragment key={group.key}>
                {renderSection(group.key, group.entries, {
                  countOverride:
                    group.key === "waiting"
                      ? waiting.length
                      : group.key === "seen"
                        ? seen.length
                        : received.length,
                })}
              </Fragment>
            ))}
            {flat.length > 0 && pageCount > 1 ? (
              <div className="history-pagination" role="navigation" aria-label="Shared pages">
                <button
                  type="button"
                  className="secondary-action pressable"
                  disabled={safePage <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Prev
                </button>
                <span className="text-xs text-[var(--subtle)] tabular-nums">
                  {safePage + 1} / {pageCount} · {flat.length} total
                </span>
                <button
                  type="button"
                  className="secondary-action pressable"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                >
                  Next
                </button>
              </div>
            ) : null}
          </>
        )}
      </PageEnter>
      <ConfirmDialog
        open={pendingDeleteId != null}
        title="Delete this share?"
        body="This removes the share from this device. You can’t undo it."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </main>
  );
}
