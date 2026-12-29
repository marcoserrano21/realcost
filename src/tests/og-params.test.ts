import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

// Resolve extensionless relative imports (e.g. "./sharing") used by Next.js/TS sources.
const resolveHook = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !specifier.endsWith(".ts")) {
      return nextResolve(specifier + ".ts", context);
    }
    throw err;
  }
}
`;
register("data:text/javascript," + encodeURIComponent(resolveHook));

const {
  OG_MAX_PRICE,
  buildCompareMetadataCopy,
  buildOgImageUrl,
  formatOgPrice,
  parseOgParams,
} = await import("../lib/ogParams.ts");
const { HOURS_BANDS } = await import("../lib/sharing.ts");

test("parseOgParams accepts valid prices with and without allowlisted bands", () => {
  const priceOnly = parseOgParams(new URLSearchParams("p=80"));
  assert.deepEqual(priceOnly, { price: 80, formattedPrice: "$80" });

  assert.equal(parseOgParams(new URLSearchParams("p=0.5"))?.formattedPrice, "$0.50");
  assert.equal(parseOgParams(new URLSearchParams("p=19.99"))?.formattedPrice, "$19.99");
  assert.equal(parseOgParams(new URLSearchParams("p=19.5"))?.formattedPrice, "$19.50");
  assert.equal(parseOgParams(new URLSearchParams("p=1200"))?.formattedPrice, "$1,200");
  assert.equal(parseOgParams(new URLSearchParams("p=0.005"))?.formattedPrice, "$0.005");
  assert.equal(
    parseOgParams(new URLSearchParams(`p=${OG_MAX_PRICE}`))?.formattedPrice,
    "$1,000,000"
  );

  for (const band of HOURS_BANDS) {
    const parsed = parseOgParams(new URLSearchParams({ p: "150", b: band.id }));
    assert.deepEqual(parsed, {
      price: 150,
      formattedPrice: "$150",
      band: band.id,
      bandLabel: band.label,
    });
    assert.equal(
      buildOgImageUrl(parsed),
      `/api/og?p=150&b=${encodeURIComponent(band.id)}`
    );
    const copy = buildCompareMetadataCopy(parsed);
    assert.ok(copy.title.includes("$150"));
    assert.ok(copy.title.includes(band.label));
    assert.ok(copy.description.includes("$150"));
    assert.ok(copy.description.includes(band.label));
  }
});

test("parseOgParams rejects invalid, out-of-range, and malformed prices", () => {
  const invalidPrices = [
    "",
    "   ",
    "0",
    "0.0",
    "-10",
    "1000000.01",
    "999999999",
    "NaN",
    "Infinity",
    "-Infinity",
    "100abc",
    "1e3",
    "0x10",
    "$100",
    "1,000",
    "<script>alert(1)</script>",
  ];

  for (const raw of invalidPrices) {
    assert.equal(parseOgParams(new URLSearchParams({ p: raw, b: "3-5" })), null, raw);
  }
  assert.equal(parseOgParams(new URLSearchParams("b=3-5")), null);
  assert.equal(parseOgParams(null), null);
  assert.equal(parseOgParams(undefined), null);
  assert.equal(buildOgImageUrl(null), "/api/og");
});

test("parseOgParams ignores invalid band values without reflecting them", () => {
  const invalidBands = ["", "99-100", "3.5", "<img src=x>", "25/hr", "u2"];
  for (const rawBand of invalidBands) {
    const parsed = parseOgParams(new URLSearchParams({ p: "120", b: rawBand }));
    assert.deepEqual(parsed, { price: 120, formattedPrice: "$120" }, rawBand);
    assert.equal(buildOgImageUrl(parsed), "/api/og?p=120");
    const copy = buildCompareMetadataCopy(parsed);
    assert.ok(copy.title.includes("$120"));
    assert.doesNotMatch(copy.title, /\(/);
    if (rawBand) {
      assert.equal(copy.title.includes(rawBand), false);
      assert.equal(copy.description.includes(rawBand), false);
      assert.equal(copy.imageAlt.includes(rawBand), false);
    }
  }
});

test("wage and private params are completely ignored and never reflected", () => {
  const secretWage = "27.83";
  const params = new URLSearchParams({
    p: "250",
    b: "5-8",
    wage: secretWage,
    w: secretWage,
    rate: secretWage,
    hourlyWage: secretWage,
    h: "8.98",
    n: "Alex",
    s: "abc123xyz0",
    reply: "1",
  });

  const parsed = parseOgParams(params);
  assert.deepEqual(parsed, {
    price: 250,
    formattedPrice: "$250",
    band: "5-8",
    bandLabel: "about 5 to 8 hours",
  });

  const ogUrl = buildOgImageUrl(parsed);
  const copy = buildCompareMetadataCopy(parsed);
  const serialized = JSON.stringify({ parsed, ogUrl, copy });

  for (const forbidden of [secretWage, "wage=", "hourlyWage", "8.98", "Alex", "abc123xyz0", "reply="]) {
    assert.equal(serialized.includes(forbidden), false, `leaked "${forbidden}" in ${serialized}`);
  }
  assert.equal(JSON.stringify(parsed).includes("wage"), false);
  assert.equal(ogUrl.includes("wage"), false);
  assert.equal(copy.title.includes("wage"), false);
  assert.equal(ogUrl, "/api/og?p=250&b=5-8");

  // Wage-only query falls back to generic metadata and image URL.
  const wageOnly = parseOgParams(new URLSearchParams({ wage: "25", hourlyWage: "25", h: "4" }));
  assert.equal(wageOnly, null);
  assert.equal(buildOgImageUrl(wageOnly), "/api/og");
  const fallbackCopy = buildCompareMetadataCopy(wageOnly);
  assert.doesNotMatch(fallbackCopy.title, /\d/);
  assert.doesNotMatch(fallbackCopy.description, /\d/);
  assert.doesNotMatch(fallbackCopy.imageAlt, /\d/);
});

test("parseOgParams handles Next.js searchParams record objects and array values", () => {
  const fromRecord = parseOgParams({
    p: ["80", "999"],
    b: ["3-5", "1-2"],
    wage: "42.5",
  });
  assert.deepEqual(fromRecord, {
    price: 80,
    formattedPrice: "$80",
    band: "3-5",
    bandLabel: "about 3 to 5 hours",
  });
  assert.equal(formatOgPrice(100), "$100");
  assert.equal(parseOgParams({ p: undefined, b: "3-5" }), null);
});
