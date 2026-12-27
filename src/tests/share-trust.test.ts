import assert from "node:assert/strict";
import test from "node:test";
import { computeRealCost, formatHours, formatMoney } from "../lib/calc.ts";
import {
  clearDraftPrice,
  DRAFT_PRICE_KEY,
  getDraftPrice,
  setDraftPrice,
  type StorageLike,
} from "../lib/draftPrice.ts";
import { shareLink, type CopyDocumentLike, type CopyTextareaLike } from "../lib/nativeShare.ts";
import { formatShareFeedback, type ShareActionKind } from "../lib/shareFeedback.ts";
import {
  clearCardNoteDraft,
  getCardNoteDraft,
  setCardNoteDraft,
} from "../lib/sharedNotes.ts";
import { bandLabel, encodeComparison, hoursToBand } from "../lib/sharing.ts";

function makeMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function makeMockCopyDocument(execResult: boolean): {
  doc: CopyDocumentLike;
  copiedValues: string[];
  appendedCount: number;
  removedCount: number;
} {
  const copiedValues: string[] = [];
  let lastTextarea: CopyTextareaLike | null = null;
  let appendedCount = 0;
  let removedCount = 0;

  const doc: CopyDocumentLike = {
    createElement: () => {
      const node: CopyTextareaLike = {
        value: "",
        readOnly: false,
        style: {},
        setAttribute: () => {},
        focus: () => {},
        select: () => {},
        setSelectionRange: () => {},
      };
      return node;
    },
    body: {
      appendChild: (node) => {
        appendedCount += 1;
        lastTextarea = node;
      },
      removeChild: () => {
        removedCount += 1;
      },
    },
    execCommand: (command) => {
      if (command === "copy" && execResult && lastTextarea) {
        copiedValues.push(lastTextarea.value);
        return true;
      }
      return false;
    },
  };

  return {
    doc,
    copiedValues,
    get appendedCount() {
      return appendedCount;
    },
    get removedCount() {
      return removedCount;
    },
  };
}

test("formatShareFeedback covers every kind and outcome with privacy copy", () => {
  const price = 80;
  const wage = 23.47;
  const result = computeRealCost(price, { hourlyWage: wage, shiftHours: 8, dinnerCost: 25 });
  const exactHours = formatHours(result.hours);
  const band = hoursToBand(result.hours);
  const label = bandLabel(band);
  const priceLabel = formatMoney(price);
  const url = encodeComparison("https://realcost.app", { price }, { shareId: "abc123", band });
  const kinds: ShareActionKind[] = ["send", "challenge", "reply", "reshare"];

  for (const kind of kinds) {
    const copied = formatShareFeedback("copied", { priceLabel, bandLabel: label, kind, url });
    assert.equal(copied.tone, "success");
    assert.ok(copied.buttonLabel.length > 0);
    assert.ok(copied.message.includes(priceLabel));
    assert.ok(label && copied.message.includes(label));
    assert.match(copied.message, /never your wage/i);
    assert.equal(copied.message.includes(exactHours), false);
    assert.equal(copied.message.includes(String(wage)), false);
    if (kind === "challenge") assert.match(copied.message, /Shared.*pending/i);

    const shared = formatShareFeedback("shared", { priceLabel, bandLabel: label, kind, url });
    assert.equal(shared.tone, "success");
    assert.ok(shared.buttonLabel.length > 0);
    assert.ok(shared.message.includes(priceLabel));
    assert.ok(label && shared.message.includes(label));
    assert.match(shared.message, /never your wage/i);
    assert.equal(shared.message.includes(exactHours), false);
    assert.equal(shared.message.includes(String(wage)), false);
    if (kind === "challenge") assert.match(shared.message, /Shared.*pending/i);

    const cancelled = formatShareFeedback("cancelled", { priceLabel, bandLabel: label, kind, url });
    assert.equal(cancelled.tone, "neutral");
    assert.equal(cancelled.buttonLabel, "");
    assert.match(cancelled.message, /cancelled/i);

    const failed = formatShareFeedback("failed", { priceLabel, bandLabel: label, kind, url });
    assert.equal(failed.tone, "error");
    assert.equal(failed.buttonLabel, "Copy failed");
    assert.equal(failed.fallbackUrl, url);
    assert.ok(failed.message.includes(priceLabel));
    assert.ok(label && failed.message.includes(label));
    assert.match(failed.message, /never your wage/i);
    assert.equal(failed.message.includes(exactHours), false);
    assert.equal(failed.message.includes(String(wage)), false);
  }
});

test("shareLink uses native share, cancels honestly, falls back to clipboard and execCommand", async () => {
  const payload = { title: "RealCost", text: "Check yours", url: "https://realcost.app/c?p=80&b=3-5" };

  assert.equal(
    await shareLink(payload, {
      navigator: { share: async () => {} },
      document: undefined,
    }),
    "shared"
  );

  assert.equal(
    await shareLink(payload, {
      navigator: {
        share: async () => {
          const err = new Error("User cancelled");
          err.name = "AbortError";
          throw err;
        },
        clipboard: {
          writeText: async () => {
            throw new Error("should not be called on cancel");
          },
        },
      },
      document: undefined,
    }),
    "cancelled"
  );

  let copiedText = "";
  assert.equal(
    await shareLink(payload, {
      navigator: {
        share: async () => {
          throw new Error("share unavailable");
        },
        clipboard: {
          writeText: async (text) => {
            copiedText = text;
          },
        },
      },
      document: undefined,
    }),
    "copied"
  );
  assert.equal(copiedText, payload.url);

  copiedText = "";
  assert.equal(
    await shareLink(payload, {
      navigator: {
        clipboard: {
          writeText: async (text) => {
            copiedText = text;
          },
        },
      },
      document: undefined,
    }),
    "copied"
  );
  assert.equal(copiedText, payload.url);

  const mockDoc = makeMockCopyDocument(true);
  assert.equal(
    await shareLink(payload, {
      navigator: {
        clipboard: {
          writeText: async () => {
            throw new Error("permission denied");
          },
        },
      },
      document: mockDoc.doc,
    }),
    "copied"
  );
  assert.deepEqual(mockDoc.copiedValues, [payload.url]);
  assert.equal(mockDoc.appendedCount, 1);
  assert.equal(mockDoc.removedCount, 1);

  const failingDoc = makeMockCopyDocument(false);
  assert.equal(
    await shareLink(payload, {
      navigator: {
        clipboard: {
          writeText: async () => {
            throw new Error("permission denied");
          },
        },
      },
      document: failingDoc.doc,
    }),
    "failed"
  );
  assert.equal(failingDoc.removedCount, 1);
});

test("shared note drafts stay isolated per card", () => {
  let drafts: Record<string, string> = {};
  drafts = setCardNoteDraft(drafts, "card-a", "birthday shoes");

  assert.equal(getCardNoteDraft(drafts, "card-a", undefined), "birthday shoes");
  assert.equal(getCardNoteDraft(drafts, "card-b", undefined), "");
  assert.equal(getCardNoteDraft(drafts, "card-c", "existing note"), "existing note");

  drafts = setCardNoteDraft(drafts, "card-b", "weekend trip");
  assert.equal(getCardNoteDraft(drafts, "card-a", undefined), "birthday shoes");
  assert.equal(getCardNoteDraft(drafts, "card-b", undefined), "weekend trip");

  drafts = setCardNoteDraft(drafts, "card-a", "");
  assert.equal(getCardNoteDraft(drafts, "card-a", "saved note"), "");
  assert.equal(getCardNoteDraft(drafts, "card-b", undefined), "weekend trip");

  drafts = clearCardNoteDraft(drafts, "card-a");
  assert.equal(getCardNoteDraft(drafts, "card-a", "saved note"), "saved note");
  assert.equal(getCardNoteDraft(drafts, "card-b", undefined), "weekend trip");
});

test("draft price persists across reads, sanitizes input, and clears on reset", () => {
  const store = makeMemoryStorage();

  assert.equal(getDraftPrice(store), "");
  assert.equal(setDraftPrice("80", store), "80");
  assert.equal(store.data.get(DRAFT_PRICE_KEY), "80");
  assert.equal(getDraftPrice(store), "80");

  assert.equal(setDraftPrice("$1,250", store), "1250");
  assert.equal(getDraftPrice(store), "1250");

  assert.equal(setDraftPrice("0", store), "");
  assert.equal(store.data.has(DRAFT_PRICE_KEY), false);
  assert.equal(getDraftPrice(store), "");

  setDraftPrice("95", store);
  assert.equal(getDraftPrice(store), "95");
  clearDraftPrice(store);
  assert.equal(getDraftPrice(store), "");
  assert.equal(store.data.has(DRAFT_PRICE_KEY), false);
});
