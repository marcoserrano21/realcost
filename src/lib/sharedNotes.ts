/**
 * Per-card note draft isolation for the Shared list.
 * Keeping drafts keyed by entry id ensures typing in one card never leaks into another.
 */

export function getCardNoteDraft(
  drafts: Record<string, string>,
  entryId: string,
  savedNote?: string
): string {
  return Object.prototype.hasOwnProperty.call(drafts, entryId)
    ? drafts[entryId]
    : (savedNote ?? "");
}

export function setCardNoteDraft(
  drafts: Record<string, string>,
  entryId: string,
  value: string
): Record<string, string> {
  return { ...drafts, [entryId]: value };
}

export function clearCardNoteDraft(
  drafts: Record<string, string>,
  entryId: string
): Record<string, string> {
  if (!Object.prototype.hasOwnProperty.call(drafts, entryId)) return drafts;
  const next = { ...drafts };
  delete next[entryId];
  return next;
}
