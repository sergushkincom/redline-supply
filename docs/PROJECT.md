# Project passport

## Purpose

Redline Supply is a clickable prototype of one procurement loop: see a gap in supplier data, ask the suppliers who matter, compare their answers with the math visible, and approve every changed field before it touches master data.

## Audience

- Buyers and category managers who send requests and compare quotes.
- Compliance managers who watch REACH, RoHS, CBAM, EUDR and supply-chain due diligence coverage.
- Heads of procurement who give the second approval on sensitive changes.

## Status

First version. Local demo with seeded data. No login, no email, no ERP connection.

Live URL: https://redline.sergushkin.dev

## Stack

Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn-style components (owned source, Radix primitives), TanStack Table, Recharts, Zustand, Vitest, Playwright.

## Data

All data is fictional and generated from a fixed seed in `lib/mock`. 64 suppliers, 1,300 articles, five campaigns. The same records appear on every fresh load. Visitor decisions are kept in `localStorage` until "Reset demo".

The demo clock is 20 Nov 2026, Europe/Berlin, so expiry and due dates do not drift.

## Screens

| Route | What it shows |
|---|---|
| `/` | What needs the current role |
| `/suppliers`, `/articles` | Filterable directories |
| `/suppliers/[id]` | Profile, field history, activity |
| `/requests`, `/requests/[id]` | Campaigns and recipient states |
| `/requests/[id]/responses` | Raw answers, quantity scenarios, and a side-by-side compare (`?compare=pilot,volume`) |
| `/requests/[id]/review` | Field-by-field approval |
| `/reports/[regulation]` | Coverage for CBAM, REACH, RoHS, EUDR, LkSG |

## Decisions

- A price change is sensitive when the current or the proposed value is at least €500. Bank details, REACH, RoHS, the LkSG self-assessment and CO₂e always need two approvers.
- Approving a row draws a line through the old value from left to right and briefly highlights the new value green. A sensitive field shows a filling meter, "1 of 2 approvals", until the second person approves. Reduced motion skips the animation and shows the result at once. Below 1280px each row stacks (name and actions, then current, proposed and source) and the approval summary follows the list. From 1280px up the summary stays in the right-hand column.
- Supplier groups on the review screen fold open and shut. The group height eases, and the rows underneath follow, so the list does not jump. Approving or rejecting a field washes that row for a moment. A supplier with nothing left to review shows a Done pill (Fertig in German). Reduced motion skips the motion and shows the end state at once.
- Changing a scenario quantity counts each supplier total to the new figure and slides the rows into price order. The best price badge stays on the cheapest row and travels with it. Reduced motion skips the count and the slide.
- Two quantity scenarios sit side by side on the responses screen. Open it from Scenarios, or with `?compare=pilot,volume`. Annual volume keeps the quoted price. Pilot lot, volume award and the draft quantities move unit price, lead time and risk by a visible formula. Those figures are not written on the supplier. Lower price, cost, lead time and risk read as better. Switching scenarios counts the numbers. Reduced motion shows the result at once.
- The RoHS campaign and the CBAM campaign both start in review. One is the field-diff screen, the other is what moves the coverage numbers.
- "Unfinished" means recipients who have not fully answered.
- Each request row has a four-step strip: Sent, responses so far, review, approved. The line fills up to the current state, and the response step shows how many suppliers have answered. Hover, keyboard focus, or a tap (when hover is unavailable) opens a small peek with the best unit price still in play and the deadline. A rejected price is left out. Reduced motion shows the peek and the fill at once.
- There is no phone number on a supplier. Streets are invented.
- The product name in the UI is Redline Supply until a final name is chosen.
- Sparklines are Recharts. The in-cell spend bar is a plain meter so 64 rows stay light.
- Each screen has its own page title. The static file carries it in English, and the tab follows the chosen language once the page loads. Every screen has one main area and one first-level heading.
- `metadataBase` is the public address, so link previews load their image. Without it the build writes localhost.
- Home is a paper worksheet: dense rows, one shared timeline of deadlines for the next two weeks, and red only on overdue answers and expiring documents. The same reviews, reminders, document links and gap requests are still there.

## Open questions

- The final product name, if it is not Redline Supply.
- Whether lead time stays scenario math or becomes a field the supplier answers.
- Whether the live demo keeps local changes or always resets.
- A real supplier form, document extraction and ERP import are out of this version. The seams are `lib/extract`, `lib/send` and the `erp_import` source.

## Owner

Denys Sergushkin
