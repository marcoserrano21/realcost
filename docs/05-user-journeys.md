# User Journeys & Flows

> **Current model (December 15, 2026):** comparison links carry price plus an approximate sender hours range (`p` + `b`, for example about 3 to 5 hours), which can imply a broad pay range but never contains exact wage or exact hours. There are no Private/Exact modes. The $22 comparison reference is illustrative, not a sourced US median. Limited allowlisted usage events POST to the first-party `/api/analytics` endpoint by default; wage, exact hours, and history stay on device. Sections below have been updated to this model; older implementation plans are labeled historical.



End-to-end paths through RealCost — from first visit to closed comparison loop. Use these for UX reviews, QA scenarios, and portfolio walkthroughs.

**For screen-level states, scenarios, and a prioritized friction backlog → [15 — Screen Flows & Scenarios](./15-screen-flows-and-scenarios.md).**

**Live:** [https://realcost-xi.vercel.app/](https://realcost-xi.vercel.app/)

---

## Context / Problem

RealCost is not optimized for “open app daily.” It wins in **moments**: standing in a store, scrolling a drop, negotiating a purchase with someone else.

Journeys must be short, reversible, and privacy-safe. Every extra step before the first **hours** reveal costs hypothesis validation.

---

## Journey Map Overview

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐
│  Onboard    │ ──► │  Calculate   │ ──► │  Decide     │ ──► │  Share       │
│  (once)     │     │  (repeat)    │     │  (optional) │     │  (loop key)  │
└─────────────┘     └──────────────┘     └─────────────┘     └──────┬───────┘
                                                                      │
                    ┌──────────────┐     ┌─────────────┐              │
                    │  Shared tab  │ ◄── │  Recipient  │ ◄────────────┘
                    │  (local inbox)│     │  `/c` flow  │
                    └──────────────┘     └─────────────┘
```

---

## Journey A — First Visit (Onboarding → First Magic)

### Context

New user arrives with no `localStorage` state. Goal: first **price → hours** reveal in under 60 seconds.

### Steps

1. **Landing** — 2-step onboarding (value preview → take-home wage entry; no name/focus/tone gate)
2. **Home** — price input with preset chips ($15 lunch, $80 shoes, $250 concert, $1,200 rent)
3. User enters price → **staggered reveal**: hours → Send / Challenge → category → decisions → ShareCard
4. Optional category → Bought / Thinking / Skipped (one-shot lock on Home; haptic on commit)
5. `onboarding_completed` / `calculation_created` analytics as applicable

### Artifacts

- `UnitsSetup.tsx` — one-way door until complete; wage range chips store midpoint in `realcost:units`
- `wageBuckets.ts` — `$15–20` / `$20–25` / `$25–35` / `$35+` / Custom midpoints
- `OnboardingCostPreview.tsx` — digit reels preview
- `WelcomeModal.tsx` — first-run greeting
- `markWelcomeSeen()` — prevents repeat welcome

### Success criteria

- User sees formatted hours before any share prompt
- Wage saved only to `realcost:units` (bucket midpoint or exact)
- Exact rate editable later in Settings
- No account creation, no email

### Friction risks

| Risk | Mitigation |
|------|------------|
| Setup feels like a finance app signup | Lead with “one number” framing, not “financial profile” |
| User abandons before rate entry | Live preview with default rate; personalize next |
| Tone choice paralysis | Default Gently; change anytime in Settings |

---

## Journey B — Repeat Calculation (Core Habit Loop)

### Context

Returning user with saved units. RealCost is a **decision tool**, not a dashboard.

### Steps

1. Open Home tab — streak above header; price field ready
2. Enter price → result updates live via `computeRealCost()`; reveal stack animates
3. Optional **category** selection (re-tap to clear) → `category_selected` event
4. Tap **Bought** / **Thinking** / **Skipped** (accent borders match History icons)
5. Tone-aware sheet via `getDecisionCopy()` — weekly skip / hours-kept summary when relevant
6. Entry appended to `realcost:log`; Home choice locks (change category or choice in History)
7. Secondary UI collapses (category + share poster); Send CTA remains
8. Meaningful Skipped (≥1h) can arm A2HS peak; `decision_*` analytics event

### Repeat value

- **History tab** — filter by decision/category; sort + date; recategorize; heat lenses
- **Weekly streak + hours kept** — paused hours, flame chip, shareable “I kept N hours”
- No push notifications — user returns when a purchase moment happens

### Success criteria

- Second calculation faster than first (units cached)
- Decision logging feels lightweight — one tap, dismiss sheet
- History reflects accurate timestamps and categories

---

## Journey C — Share (Sender)

### Context

User wants someone else to see what the price costs *them* — without exposing wage.

### Steps

1. From result state, tap **Send this price** (or Save/share image / video; optional Post / Story format)
2. `share_started` event (`privacy`, optional `challenge`)
3. System builds URL via `encodeComparison()` using Settings privacy mode:
   - **Comparison:** `p` + `b` (hours range) + optional `s` — **never exact hours or wage**
4. **Share card** preview — poster 4:5, story 9:16, or dual when challenge-complete
5. Optional **Save / share video** — ~3.5s digit-reel WebM (MP4 when supported); reduced-motion falls back to PNG
6. Native share sheet OR clipboard fallback (`nativeShare.ts`; cancel ≠ copy)
7. `share_completed` event; first successful share arms A2HS peak
8. `addComparisonEntry({ role: "sent", shareId, ... })` → **Shared** tab (Waiting)

### Share copy

> This $150 cost me 6h of work. What does it cost you?  
> (banded range shown up front, exact comparison stays private)

### Success criteria

- Shared URL contains **no wage parameter**
- Comparison URLs carry `b` (range), never `h` (exact hours)
- Sender sees entry under Shared → Waiting
- Name never appears in the URL

### Friction risks

| Risk | Mitigation |
|------|------------|
| Ugly link preview | Challenge-framed OG (`compareOg.ts`) without wage |
| Share abort counted as success | AbortError → cancelled; no fake clipboard toast |
| Range disclosure surprise | Sharing copy states the broad pay-range implication before sending |
| User hesitates to share income | Copy states the range implies only a broad pay range; sharing is always optional |

---

## Journey D — Recipient (Comparison Loop Closer)

### Context

Recipient receives a `/c` link with price plus sender hours range (`p` + `b`). May never have used RealCost before. OG / copy frames it as a **challenge**, not a download pitch.

### Steps

1. Open `/c` — tab bar **hidden**; cinematic reveal ritual
2. Decode params; **legacy `n=` ignored**
3. **Instant illustrative reference teaser** — “At the illustrative $22/hr reference, this is Xh” from local constant (`benchmarkHoursForPrice`); not a URL param
4. See sender range up front, enter wage, then side-by-side with a careful verdict (more life / less life / within their shared range)
5. Broken link state if params invalid — friendly error, link Home
6. Optional **React**: send hours back via `reply=1` + `h` + matching `s`
7. `addComparisonEntry({ role: "received", ... })` on recipient device
8. Sender’s Shared tab moves entry to **Seen** when reaction applied on-device
9. When both sides have hours → dual challenge card unlocks

### Privacy flow

Recipient wage → their device only. Never appended to URL. Never sent to analytics. The illustrative $22/hr reference is a display-only constant, not a sourced median.

### Success criteria

- Recipient can complete without account
- Invalid URLs degrade gracefully
- Reactions require no server — matching `shareId` on opener’s device

### This is the hypothesis gate

> Share → open → complete → (ideally) re-share / react

---

## Journey E — Settings & Reset

### Context

User adjusts rate, look & feel, or sharing mode.

### Paths

| Action | Effect |
|--------|--------|
| Edit wage/units | Saves to `realcost:units`; dispatches `realcost:units-updated` |
| Theme / motion | `realcost:theme`, `realcost:motion` → `html` class / `data-reduce-motion` |
| Sharing explanation | Settings and share copy state price + hours range, never exact wage |
| Change tone / focus | Updates copy lens and personalization |
| Reset onboarding | Clears units/name/personalization/welcome; **keeps history + comparisons** |
| Reset RealCost | `clearAllData()` — full wipe with `ConfirmDialog` |

### Success criteria

- Destructive actions require explicit confirmation
- Rate change immediately affects next calculation
- Sharing copy makes the hours-range disclosure clear before sending

---

## Navigation Grammar

| Rule | Rationale |
|------|-----------|
| Tabs are peers | Home / **Shared** / History / Settings — equal weight |
| `/c` hides tab bar | Recipient flow is a focused task |
| Onboarding is one-way door | First-run setup → Home; TabBar hidden until units exist |
| Shared ≠ social feed | Local inbox only; Waiting / Seen / Received |
| TabBar clears home indicator | `viewportFit: cover` + safe-area bottom inset |

### Tab responsibilities

| Tab | Primary job |
|-----|-------------|
| **Home** | Calculate + categorize + decide + share |
| **Shared** | Sent/received inbox + reactions + challenge dual |
| **History** | Personal decision log + filters + heat lenses + recategorize |
| **Settings** | Rate, look & feel, sharing mode, reset |

---

## Journey × Analytics Mapping

| Journey step | Event |
|--------------|-------|
| First setup complete | `onboarding_completed` |
| Valid price entered | `calculation_created` |
| Category picked | `category_selected` |
| Decision logged | `decision_bought` / `decision_skipped` / `decision_thinking` |
| Share initiated | `share_started` (+ `privacy`, `challenge`) |
| Share delivered | `share_completed` (+ `method`, `privacy`, `challenge`) |
| Share image | `share_image_started` / `share_image_completed` |
| Share video | `share_video_started` / `share_video_completed` |
| `/c` opened | `comparison_opened` |
| Recipient enters rate | `recipient_calculation_completed` |
| Recipient shares back | `recipient_shared` |
| Reaction | `reaction_sent` / `reaction_received` |
| Install cue | `a2hs_prompt_shown` / `a2hs_dismissed` / `a2hs_choice` |

All events pass through wage/name stripper in `analytics.ts`.

---

## Outcomes / Success Criteria

| Outcome | Measure (internal) |
|---------|-------------------|
| First visit → first hours | Funnel: onboarding → calculation_created |
| Calculation → share | share_started / calculation_created ratio |
| Share → recipient complete | recipient_calculation_completed / comparison_opened |
| Loop close | recipient_shared / recipient_calculation_completed |

No public metrics claimed until organic experiments run.

---

## Risks / Open Questions

| Risk | Question |
|------|----------|
| Recipient bounce on wage entry | `/c` illustrative reference teaser + ritual reduces form feel — still watch completion |
| Shared tab discovery | Do senders know Waiting → Seen? Honesty banner helps |
| Range disclosure comprehension | Watch share completion after the range explanation |
| History without share | Journey B alone doesn't validate hypothesis — acceptable but insufficient |
| Deep link OG | Challenge framing vs “enter your rate” clarity |
