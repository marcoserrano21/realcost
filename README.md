# RealCost

RealCost turns any price into hours of your life, then lets you challenge someone else with the same price without ever sharing your wage.

Live: https://realcost-xi.vercel.app

## What it does

One input, one number, one decision, one share.

- Enter a price and your hourly rate (or use the estimate-my-rate helper) and see the price as hours of work, hero-size.
- Decide, then share: the flow runs Result → Decision → Share.
- Sharing shows a confirmation first, stating exactly what the link carries: the price and an hours band, never your wage. The pending challenge waits in Shared, with per-card notes.
- The recipient opens the link, sees the sender's hours band, enters their own rate on their own device, and sees their own hours for the same price: "Same price, different life." Recipient pages carry RealCost branding, a "What is RealCost" explainer, and a way back to the pre-reveal state.
- The interface uses a glass navigation bar (sliding spring capsule, scroll-aware shrink, specular edge) and a desktop rail/frame layout.

The price-to-hours mechanic is common, and several apps already do calculations, decisions, history, and share cards. RealCost's differentiation hypothesis, not a proven first-to-market claim, is the person-to-person comparison loop. That loop is the whole experiment, and its conversion is not yet measured: there are no real traffic or share-loop numbers to report yet.

## Privacy

Local-first. There are no accounts and no database of personal data. Your exact wage, exact hours, and decision history stay in `localStorage` on your device and are not synced to a server.

A share link carries only the purchase price and an hours band for the sender: under 1, 1–2, 2–3, 3–5, 5–8, 8–13, 13–21, 21–34, or 34+ hours. That band can imply a broad hourly-pay range, but the link never contains the exact wage or exact hours.

RealCost also sends limited product-usage events to its first-party `/api/analytics` endpoint to understand feature usage; the current handler sanitizes allowlisted fields and does not persist events in an application database. Those events are designed to exclude wages, names, and purchase amounts, and your analytics choice is preserved across visits.

## December 2026 rebuild

In December 2026 RealCost was rebuilt from a 10-user simulated audit (4 yes / 4 maybe / 2 no; simulated, not real user research). The work shipped as PRs #16–#21:

- **Share Trust Pass (PR #16):** guaranteed share/challenge confirmation stating price + hours band + never your wage, pending challenge in Shared, recipient hero-size hours, per-card notes, analytics choice preservation, explained disabled states, viewport-capped overlays, and price persistence.
- **Week 2 (PR #17):** recipient branding, "What is RealCost," Back to pre-reveal, Result → Decision → Share ordering, estimate-my-rate helper, desktop rail/frame, and the glass nav.
- **Deletion batches 1–3 (PRs #18–#20):** dead code and 7 dependencies removed, along with the streak, heat map, install prompt, tones, categories, and odometer. Roughly 7,500 lines removed across the batches including the lockfile. Legacy stored data from before the deletions is still readable.
- **Device and accessibility pass (PR #21):** see below.

Monetization is on hold pending share-loop validation.

## Accessibility

The PR #21 pass measured, headless, across 320–1440px widths:

- Zero interactive targets under 44px.
- 16px inputs (no iOS focus zoom).
- AA contrast, with primary text raised from 3.0:1 to 5.45:1+.
- Dialog focus traps, radiogroup arrow-key navigation, and a skip link.
- Full-sentence live-region announcements.

Not yet verified: real iOS device behavior and screen reader behavior. Those checks are still owed; the measurements above are headless only.

## Stack

Next.js 16 (App Router) + TypeScript + Tailwind. Deployed on the Vercel free tier. $0/mo to run.

## Run it

```bash
npm install
npm run dev
```

Node 22+ required. `npm test` runs the unit tests (90/90 passing as of PR #21), `npm run build` is the production build.

## Docs

- `SPEC.md` — the locked v1 scope, what shipped, what was deliberately deferred, and the metric that matters (share → opened → recipient completes → recipient shares).
- `docs/` — architecture, design system, branding, marketing, roadmap, changelog, UI/UX notes.
