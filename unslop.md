# Unslop: Screen 2 audit

I went through every Screen 2 page plus its drawers and main states: about 50 phone-size screenshots, two desktop views and the CSS. Nothing in the project was changed.

**Verdict:** this needs polish, not a redesign. It has no emoji icons, gradient text or invented stats. The AI look comes from six habits repeated on almost every page.

## The repeated habits, worst first

1. **The purple-to-blue balance card.** It stacks a gradient, a blue glow, contour lines, a shimmer every 12 seconds and a glass button ([styles](src/app/screen2/mobile-bill.module.css#L273), [glow](src/components/design-system/balance-glow.module.css#L7)). This is the strongest AI tell in the app, and the 404 reuses it.
2. **Slogans where information should be.** They're short, balanced and could fit any app:
   - "A little shared, a little simpler" (used twice)
   - "Good food. Great company. Fair shares."
   - "A little receipt. A lot less math."
   - "One receipt. Less typing."
   - "The little updates will live here."
3. **Tiny spaced-out capitals above every title.** "WEEKEND DINNER" sits on nearly every page and drawer. "TOTAL EXPENSE", "ITEM BY ITEM" and "SCREEN 2" do the same.
4. **Everything is a pill.** Fields, buttons, people, toggles and cards all have big round corners, so nothing stands out.
5. **Purple and bold everywhere.** Links, icons, labels, chevrons and buttons are all purple. [One stylesheet](src/app/screen2/mobile-bill.module.css) also has about 20 nearly identical mauve text colors.
6. **White cards with soft purple shadows** on a lavender page, which is the default AI app background.

## Page by page

| Page | What looks AI | Level |
|---|---|---|
| **Overview** | Balance card, slogans above and below the title, three-stat row, a separate card for each activity | High |
| **Overview, empty** | Same card showing $0.00, three zero stats, two add-expense buttons, floating receipt art | High |
| **Preview page** (`/screen2`) | "Every bill starts somewhere.", lavender glow background | High |
| **Scan a receipt** | Centered art, slogan and three stacked buttons | Medium |
| **Scanning** | "Finding the little details…", glowing scan line, pulsing dots, purple bands beside the photo | Medium |
| **Add / edit expense** | Every control is the same pill; filler subtitles | Medium |
| **Add to the bill** | "We'll handle the math", tinted card with a glow behind the art | Medium |
| **People** | "The people at your table", purple names, a green dot on everyone | Medium |
| **404** | The plate is original; the gradient behind it isn't | Medium |
| **Bill deleted** | Green tick and "All done here." for a deletion | Medium |
| **Expenses** | Date and receipt status repeated on each card; stock "no results" magnifier | Low |
| **Expense details** | Only the capitals label and the purple share amount | Low |
| **Check the receipt** | "ITEMS" in wide capitals; otherwise specific and useful | Low |
| **Added to the bill** | Slightly shiny green seal | Low |
| **Settle** | Glossy balls and purple haze are on the AI list, but here they show who owes what | Low |
| **Menu, QR, Join, delete prompts** | Mostly plain; only the shared habits | Low |

## Keep these

- The Settle orbit and "All paid. Now you owe each other."
- The torn receipt cards and the mended plate
- The real receipt crop when checking a price
- The tuk-tuk icon and the Malis details

## Layout bugs I noticed

- The payment notice covers the "Settle up" title.
- "Remove payment QR" touches the QR card, and "Copy invitation link" touches the row above it.
- Overlapping avatars cut off initials, so "SO" reads like "SC".

I didn't open the person and category pickers or the full-size receipt photo, and I judged most motion from the code.

## What I'd fix first

1. Make the balance card one solid purple with no glow, lines or shimmer.
2. Replace the slogans with facts, such as "3 people · 29 Oct".
3. Remove the capitals labels.
4. Use smaller corners on fields and cards, and keep pills for people and main buttons.
5. Limit purple to actions and selected items, with three text colors.

These styles are partly shared, so some changes would also reach the design system page and possibly the live bill page.

Do you want me to start with the first three on Screen 2 only?

---

# Follow-up

> did you actually use the unslop pluggin for this lol ?

Yes, but only the audit half, and I skipped a step. 😅

**What I used:** I checked your pages against its list of AI-looking signs. That's where the gradients, glows, spaced-out capitals, pill shapes and slogans came from. The layout bugs and the "keep these" list were my own judgment.

**What I skipped:** it says to give you a five-line design direction with the audit, and I jumped straight to a fix list. Here it is:

## Design direction

- **Product:** splits a shared bill between friends, from the receipt photo to everyone being paid back.
- **Character:** warm, honest, a little playful.
- **World:** the table after dinner in Phnom Penh, with paper receipts, ceramic plates and evening light.
- **Moments:** the torn paper receipts and the Settle orbit. These get the rich color and detail, and everything around them stays quiet.
- **Signature:** the gold repair line from your 404 plate, used only when something is made whole, like a bill being fully settled.

In practice, warm paper tones would replace the lavender background, and your purple would stay for main actions and selected items.

## What hasn't run yet

Its nine fixing passes, because you only asked for a scan. They go in order:

1. Spacing
2. Color
3. Icons
4. Copy
5. Type
6. Layout
7. Details
8. Visuals
9. Motion

That would replace the "first three" order I suggested. The plugin also says a mostly designed app should get a light polish that keeps its brand and layout, and I think that fits here.

Does this direction feel right? If so, I'll run the passes on Screen 2 only and leave the orbit idea, receipt cards and plate as they are.
