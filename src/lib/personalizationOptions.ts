import type { PurchaseCategory, SpendingFocus } from "./storage";

export const SPENDING_FOCUS_OPTIONS: { value: SpendingFocus; label: string }[] = [
  { value: "shopping", label: "Shopping & style" },
  { value: "eating_out", label: "Eating out" },
  { value: "subscriptions", label: "Subscriptions" },
  { value: "big_purchases", label: "Big-ticket items" },
  { value: "impulse", label: "Impulse buys" },
  { value: "unsure", label: "Not sure yet" },
];

export const PURCHASE_CATEGORY_OPTIONS: {
  value: PurchaseCategory;
  label: string;
}[] = [
  { value: "shopping", label: "Shopping" },
  { value: "food", label: "Food & drinks" },
  { value: "subscriptions", label: "Subscriptions" },
  { value: "entertainment", label: "Entertainment" },
  { value: "travel", label: "Travel" },
  { value: "tech", label: "Tech" },
  { value: "others", label: "Others" },
];

export function getLegacyCategoryDisplay(entry: {
  category?: PurchaseCategory;
  categoryLabel?: string;
}): string | null {
  const explicit = entry.categoryLabel?.trim();
  if (explicit) return explicit;
  if (!entry.category) return null;
  return PURCHASE_CATEGORY_OPTIONS.find((o) => o.value === entry.category)?.label ?? null;
}
