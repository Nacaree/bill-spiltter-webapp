# Current Work

> Codex: Keep this file as a concise current snapshot under 50 lines. Replace
> outdated information, remove resolved items, and never append a historical log.

## Task

Current focus (Dec 28): receipt review **04 Items first** runs in Screen 2 (Add expense → Scan a receipt → scanning → review) on `main`, sharing one component with `/design-system#receipt-review`. Local sample data; the live `ReceiptReviewForm` is unchanged. Options 1–3 stay in the studio for comparison. Not decided: the live app. Details in HANDOFF.
Items first: receipt details and Tax, service & discount fold into one row each. Rows show faces, who shared and “~$ each”, divided by space, not lines. The editor reads Qty × Each = Line total, with Shared by, Remove item (undo) and Done. Who pays what sits on the page with no card or lines; tap a name for the breakdown. The bottom bar holds the total, a match note or a warning, and a fully round Add expense. Done shows a green seal over the receipt. Select items is removed. Purple acts, yellow asks for a look, green confirms, red is an error. Needs a check: the amber bar opens to one question at a time (`receipt-review-checks.jsx`), with that line cropped from the photo; doubtful amounts are marked in the same amber. A total or subtotal that doesn't add up must be answered before adding. The photo crop is sample-only: scans don't store where a line sits.
Settle (Dec 29): **Atelier Orbit** now also runs the real bill page's Settle section (on `main`), using the existing payment and QR actions. Next: saving the promise, which needs a migration the user applies; then the hosted Settle check, which writes test data. Details in HANDOFF.
Screen 2’s 404 (Dec 29): a plate mended with gold, for wrong links under `/screen2`. Details in HANDOFF.
Receipt scanning: `/design-system#receipt-loading-scan-frame` previews a 1px scan line inside the purple corner guides, a 3.2s scan rhythm, and a 480ms photo transition. The studio uses the main app’s receipt review form with local sample data and actions. Both use the labels By item share, Split evenly, and Custom amounts. Scanning in the studio still uses sample items.
Screen 2 Expenses shares Atelier’s summary, torn cards, search and Paper Atelier drawer with the studio. Local ledger only; main-app create-bill and real bill actions stay unchanged. Eight confirmed party-focused categories + named rides.
Drawer uses actual people/current identity, equal/exact shares, illustrative receipt viewer and compact removal. Save preserves receipt metadata; balances/activity update. Overview keeps Recent expenses + See all, with no extra +. Removal focus uses See all there; Add on Expenses/empty Overview.
Nov 16: Screen 2 Add expense has a rounded lavender Category & notes row, live category/note summary, rotating chevron, smooth expansion and inset keyboard focus. Everyone’s share preview is removed; splitting/validation remain. Shared form headers use the people drawer’s white surface fade while scrolled, clearing at the top/reopen.
Empty Expenses heading: “No expenses yet.” It has one main Add expense action; the duplicate Add first expense link is removed. It uses the user’s receipt/arrow/dollar-coin reference. “No expenses found” uses the selected Tabler outline search/question icon in purple (Nov 11). Both retain the 7px/2.4s float; paused behind drawers/offscreen/hidden tabs and still for reduced motion.
User owns real-phone keyboard/device/screen-reader/full keyboard/Firefox checks. Stage 2 skipped; Stage 3 migration user-reported applied; Stage 5 readiness done.

## Latest hosted evidence (Oct 25; not refreshed)

- Last verified Ready Production HYZYcPFFE / 876c22f; runtime matches eec047e.
- Original 13 jobs previously verified gone. Now all six Stage 6 jobs also gone;
  their six exact bucket prefixes empty. No manual cleanup or deadline edits.
- Three later jobs were pending: due since Oct 25 15:42, attempts=1, unleased.
  First scheduled opportunity was Oct 26 03:00–03:59 GMT+7; follow-up remains open.
- Retained synthetic bill/receipt active, confirmed, attempt_count=1, same one $12
  expense ID. Stored image 59,685 bytes; SHA-256 EXACT match to Oct 24 baseline.
- Fresh incognito page visibly showed Receipt confirmed + actual Uploaded receipt;
  no missing-image fallback or reconfirmation controls. No join/provider call.
  Normal-session content was blank; its owner-session recheck is not claimed passed.
- Totals unchanged: 20 bills / 9 confirmed receipts / 11 expenses including fixture
  Stage 4 retained image synthetic 2026-10-24. Original baseline minus fixture 19/8/10.
- KEEP fixture active for Oct 26 follow-up. IDs/hash/evidence in HANDOFF;
  local report /private/tmp/stage4-followup-2026-10-25.json.
- Exact cron time/aggregate log not recovered: prior Vercel log window only 1h;
  later browser-control timeout blocked fresh dashboard check. Source not proven
  by queue outcome alone. No new automation/reminder scheduled.
- Sentry last rechecked Oct 24: BILL-SPLITTER-WEBAPP-7 one event, unresolved;
  no recurrence/cleanup issue then. Not rechecked Oct 25; incident stays open.

## Remaining / closeout

- Verify three later sweeps after Oct 26 daily run; retain/reopen fixture again,
  then delete only it via lifecycle and record its normal future final sweeps.
- Direct scheduled invocation/result remains separate missing evidence. Daytime
  queue/hash/UI verification is valid even when the detailed log window is missed.
- User records manual/device outcomes before Stage 7 signoff; Phase 4 remains open.
- Collect safe provider HTTP status/classification on recurrence; no proven fix.
- Local UI only; no hosted writes/migrations. Deployment/cleanup not refreshed. Nov 11: receipt-camera studio preview fits content, with a 25px scene-to-button gap and shared DesignButton sizing/feedback; Chrome/WebKit phone/desktop checks pass.
- Dec 28 (Settle + Items first merged): 500 offline pass / eight hosted skipped; lint/format/production build pass; studio browser suite passes (outdated Clear filters test corrected). An empty Expenses tab with nothing typed now offers Show all expenses instead of Clear search. No real-phone check; groups over three people only mocked up. Nov 16 scanning/form browser evidence remains in HANDOFF.
- Preview shares Production; no isolated backend. QR-orphan retry limit remains. Privacy/Help content stays off to-do list.
