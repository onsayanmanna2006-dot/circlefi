# CircleFi design system

The world: a lacquered table at night with a circle of people around it and the pot in the middle. Dark because the owner pinned it; warm because the subject is savings and gold (altın günü literally means "gold day").

Tokens live in `web/app/globals.css` (`@theme`); use the Tailwind names below, never raw hex in components.

## Colour

| Token | Value | Job |
|---|---|---|
| `ink` | `#0c0b09` | page ground |
| `ink-2` | `#13110e` | raised panels, cards |
| `ink-3` | `#1b1814` | inputs, wells, empty progress |
| `line` / `line-2` | paper at 9% / 16% | hairlines, borders |
| `paper` | `#f3ede2` | primary text |
| `paper-2` | `#b3aa9a` | secondary text (8.6:1 on ink) |
| `paper-3` | `#8a8172` | tertiary text, unpaid seats (5.1:1) |
| `gold` / `gold-2` / `gold-deep` | `#e9b44c` / `#f6cf7d` / `#8a6420` | the pot, money amounts, the receiver, the one primary action |
| `verdigris` | `#6fb7c8` | paid, confirmed, links: the only cool colour |
| `coral` | `#f0806b` | missed round / collateral used, errors |

Rules: gold means money or "your next move", nothing else. State is never colour alone: every paid / unpaid / defaulted mark also has a pip, a dashed stroke or words. Avatars use muted `oklch(0.36 0.05 h)` discs with hues kept away from gold and coral.

## Type

- Display: Instrument Serif 400 (`display` utility, `font-display`), with italic for the gold emphasis phrase. Used for headlines and for every big number (pot, countdown, seats, amounts).
- UI: Inter (`font-sans`), `tnum` utility for amounts, addresses and counts.
- Scale: hero `clamp(3rem, 5.6–7.4vw, 5.4rem)`, page titles `clamp(2.75rem, 6vw, 4.5rem)`, section titles 3xl–4rem, body 15–18px at `paper-2`.

## Shape and material

- Radii: pills (`rounded-full`) for buttons, chips and segmented controls; 24–28px for panels.
- Film grain over the whole page (`body::after`, SVG turbulence at 7% overlay).
- Glass only on the pot disc in the centre of the ring.
- Shadows only under the primary gold button (soft, offset, gold-tinted) and the wallet menu.

## Signature: the ring (`web/components/ring.tsx`)

`RingStage` draws seats around a table: verdigris dashes stream from paid seats into the pot, coral from covered seats, gold from the pot to the receiver (haloed, "receives the pot"). The pot is a gold coin resting on the rim facing the receiver and travelling to them on payout. Reused by the landing hero (`hero-ring.tsx`, scripted loop), the dashboard (`CircleRing`), the create preview and, as `MiniRing`, the circle cards.

## Motion

One authored moment per page: the hero loop, the dashboard flows and count-up. Expo-out easing (`cubic-bezier(0.16,1,0.3,1)`), content visible by default, `MotionConfig reducedMotion="user"` plus CSS fallbacks stop the loops and flows.

## Browser surfaces

Gold text selection, gold caret, gold focus ring with 3px offset, thin warm scrollbars, `color-scheme: dark`.
