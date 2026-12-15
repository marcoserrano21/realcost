const MAX_PRICE = 999_999_999;

function clampPrice(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(MAX_PRICE, value);
}

/**
 * Bucketed sender hours. A link may carry a band id (`b`), never exact
 * hours: price plus exact hours would recover the sender's wage exactly.
 * A band only narrows the wage to a range, which is the tradeoff that
 * makes a real side-by-side comparison possible.
 */
export const HOURS_BANDS = [
  { id: "u1", label: "under 1 hour", min: 0, max: 1 },
  { id: "1-2", label: "about 1 to 2 hours", min: 1, max: 2 },
  { id: "2-3", label: "about 2 to 3 hours", min: 2, max: 3 },
  { id: "3-5", label: "about 3 to 5 hours", min: 3, max: 5 },
  { id: "5-8", label: "about 5 to 8 hours", min: 5, max: 8 },
  { id: "8-13", label: "about 8 to 13 hours", min: 8, max: 13 },
  { id: "13-21", label: "about 13 to 21 hours", min: 13, max: 21 },
  { id: "21-34", label: "about 21 to 34 hours", min: 21, max: 34 },
  { id: "34p", label: "34 or more hours", min: 34, max: Number.POSITIVE_INFINITY },
] as const;

export type HoursBand = (typeof HOURS_BANDS)[number];
export type HoursBandId = HoursBand["id"];

export function isHoursBandId(value: string | null | undefined): value is HoursBandId {
  return HOURS_BANDS.some((band) => band.id === value);
}

export function bandById(id: string | null | undefined): HoursBand | undefined {
  return HOURS_BANDS.find((band) => band.id === id);
}

export function hoursToBand(hours: number): HoursBandId | undefined {
  if (!Number.isFinite(hours) || hours <= 0) return undefined;
  return HOURS_BANDS.find((band) => hours >= band.min && hours < band.max)?.id;
}

export function bandLabel(id: string | null | undefined): string | undefined {
  return bandById(id)?.label;
}

export type ComparisonPayload = {
  price: number;
  /** Sender hours as a band id only. Never exact hours or wage. */
  band?: HoursBandId;
  /** Opaque share id for the reaction loop. Never encodes wage. */
  shareId?: string;
  /** Recipient is telling the sender they checked this price. */
  isReply?: boolean;
};

export type EncodeOptions = {
  /** Sender hours band id, from hoursToBand. Exact hours are never included. */
  band?: HoursBandId;
  shareId?: string;
  /** Marks a reply link. */
  isReply?: boolean;
};

export function newShareId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  }
  return Math.random().toString(36).slice(2, 12);
}

/**
 * Build a comparison URL.
 * Links carry price (`p`), the sender hours band (`b`), plus `s` and
 * `reply` when needed. Exact hours are never encoded: price and exact
 * hours together recover wage. A band only implies a wage range.
 */
export function encodeComparison(
  origin: string,
  payload: { price: number },
  options: EncodeOptions = {}
): string {
  const url = new URL("/c", origin);
  const price = clampPrice(payload.price);
  url.searchParams.set("p", String(price));
  if (isHoursBandId(options.band)) {
    url.searchParams.set("b", options.band);
  }
  if (options.shareId) {
    url.searchParams.set("s", options.shareId);
  }
  if (options.isReply) {
    url.searchParams.set("reply", "1");
  }
  return url.toString();
}

/** Parse comparison query params. Price required. Legacy `h` and `n` are ignored. */
export function decodeComparison(params: {
  get: (key: string) => string | null;
}): ComparisonPayload | null {
  const price = clampPrice(parseFloat(params.get("p") ?? ""));
  if (!Number.isFinite(price) || price <= 0) return null;

  const rawBand = params.get("b")?.trim();
  const band = isHoursBandId(rawBand) ? rawBand : undefined;
  const shareId = params.get("s")?.trim() || undefined;
  const isReply = params.get("reply") === "1";
  return { price, band, shareId, isReply: isReply || undefined };
}

export function shareText(
  priceLabel: string,
  options?: { isReply?: boolean; challenge?: boolean; bandLabel?: string }
): string {
  const mine = options?.bandLabel ? ` It cost me ${options.bandLabel}.` : "";
  if (options?.isReply) {
    return `I checked your ${priceLabel}.${mine} Ran my own number.`;
  }
  if (options?.challenge) {
    return `Same ${priceLabel}.${mine} Bet it costs us different amounts of life. Check yours.`;
  }
  return `What does ${priceLabel} cost you in hours of your life?${mine}`;
}

/**
 * Recipient verdict against the sender band. A band is a range, so the
 * verdict only claims a winner when the recipient hours fall outside it.
 */
export function compareVerdict(bandId: string | null | undefined, myHours: number): string | undefined {
  const band = bandById(bandId);
  if (!band || !Number.isFinite(myHours) || myHours <= 0) return undefined;
  if (myHours >= band.max) return "This costs you more life than it costs them.";
  if (myHours < band.min) return "This costs you less life than it costs them.";
  return "Your result falls within their shared range. The exact comparison stays private.";
}
