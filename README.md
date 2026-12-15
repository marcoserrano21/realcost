# RealCost

Turns a price into what it actually costs you: hours of your work, shifts, dinners. Then asks, "what does it cost someone else?"

Live: https://realcost-xi.vercel.app

## The bet

The price-to-hours mechanic is common, and several apps already do calculations, decisions, history, and share cards. RealCost's strongest differentiation hypothesis, not a proven first-to-market claim, is the person-to-person comparison loop: "Same price, different life." Share a price, a friend opens the link, enters their own wage on their device, and sees the side-by-side. That loop is the whole experiment.

## Privacy

There are no accounts and no database of personal data. Your wage, exact hours, and decision history live in `localStorage` on your device and are not synced to a server. When you share a comparison, the link includes the purchase price and an approximate range of the sender's work hours (for example, about 3 to 5 hours). That can imply a broad hourly-pay range, but it never contains the exact wage or exact hours. RealCost also sends limited product-usage events to its first-party `/api/analytics` endpoint to understand feature usage; the current handler sanitizes allowlisted fields and does not persist events in an application database. Those events are designed to exclude wages, names, and purchase amounts.

## Stack

Next.js 16 (App Router) + TypeScript + Tailwind. Deployed on the Vercel free tier. $0/mo to run.

## Run it

```bash
npm install
npm run dev
```

Node 22+ required. `npm test` runs the unit tests, `npm run build` is the production build.

## Docs

- `SPEC.md` — the locked v1 scope, what shipped, what was deliberately deferred, and the metric that matters (share → opened → recipient completes → recipient shares).
- `docs/` — architecture, design system, branding, marketing, roadmap, changelog, UI/UX notes.
