import { compareOgCopy } from "./compareOg";
import { bandById, isHoursBandId, type HoursBandId } from "./sharing";

export const SITE_URL = "https://realcost-xi.vercel.app";
export const OG_MAX_PRICE = 1_000_000;

export type OgSearchParamsInput =
  | URLSearchParams
  | { get: (key: string) => string | null }
  | Record<string, string | string[] | undefined>;

export type ValidatedOgParams = {
  price: number;
  formattedPrice: string;
  band?: HoursBandId;
  bandLabel?: string;
};

const STRICT_POSITIVE_NUMBER_RE = /^\d+(?:\.\d+)?$/;

function readSingleParam(input: OgSearchParamsInput, key: string): string | null {
  if ("get" in input && typeof input.get === "function") {
    return input.get(key);
  }
  const value = (input as Record<string, string | string[] | undefined>)[key];
  if (Array.isArray(value)) return value[0] ?? null;
  return typeof value === "string" ? value : null;
}

export function formatOgPrice(price: number): string {
  if (price < 0.01) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(price);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(price);
}

/**
 * Strictly validate OG / dynamic /c metadata params.
 * Only `p` (price, finite, > 0, <= 1,000,000) and `b` (allowlisted HOURS_BANDS id)
 * are ever read. Wage or any other query parameter is completely ignored.
 */
export function parseOgParams(
  input: OgSearchParamsInput | null | undefined
): ValidatedOgParams | null {
  if (!input) return null;

  const rawPrice = readSingleParam(input, "p");
  if (rawPrice == null) return null;

  const trimmedPrice = rawPrice.trim();
  if (!STRICT_POSITIVE_NUMBER_RE.test(trimmedPrice)) return null;

  const price = Number(trimmedPrice);
  if (!Number.isFinite(price) || price <= 0 || price > OG_MAX_PRICE) return null;

  const rawBand = readSingleParam(input, "b")?.trim();
  const band = isHoursBandId(rawBand) ? rawBand : undefined;
  const label = band ? bandById(band)?.label : undefined;

  if (band && label) {
    return {
      price,
      formattedPrice: formatOgPrice(price),
      band,
      bandLabel: label,
    };
  }

  return {
    price,
    formattedPrice: formatOgPrice(price),
  };
}

export function buildOgImageUrl(params: ValidatedOgParams | null): string {
  if (!params) return "/api/og";
  const search = new URLSearchParams();
  search.set("p", String(params.price));
  if (params.band) {
    search.set("b", params.band);
  }
  return `/api/og?${search.toString()}`;
}

export function buildCompareMetadataCopy(params: ValidatedOgParams | null): {
  title: string;
  description: string;
  imageAlt: string;
} {
  if (!params) {
    return {
      ...compareOgCopy(),
      imageAlt: "RealCost — Same dollars. Different life.",
    };
  }

  if (params.bandLabel) {
    return {
      title: `What does ${params.formattedPrice} cost you? (${params.bandLabel}) | RealCost`,
      description: `It cost them ${params.bandLabel} for ${params.formattedPrice}. See what the same price costs in hours of your life — your wage stays on your device.`,
      imageAlt: `RealCost comparison for ${params.formattedPrice}: it cost them ${params.bandLabel}. What does it cost you?`,
    };
  }

  return {
    title: `What does ${params.formattedPrice} cost you? | RealCost`,
    description: `See what ${params.formattedPrice} costs in hours of your life. Your wage stays on your device.`,
    imageAlt: `RealCost comparison for ${params.formattedPrice}. What does it cost you?`,
  };
}
