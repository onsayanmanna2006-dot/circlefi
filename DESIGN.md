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
- Depth comes from light, not glow. Panels are lit from above: `surface` (cards, secondary panels) and `surface-hi` (the action panel, create form, /me summary, dialogs) in `globals.css` stack a faint warm top gradient, a hairline border, an inset top highlight and one of three warm-black shadow tokens (`--shadow-1/2/3`). Inputs and segmented tracks are recessed (inset shadow); the selected segment and buttons are raised.
- Buttons: the primary is a gold gradient with an inset highlight and gold-tinted shadow; it lifts 1px on hover and presses down on active. The secondary does the same at lower contrast.
- Step numbers on the landing page are struck gold coins, the pot's own material.
- `Ambient` (`components/depth.tsx`) puts two slow pools of light behind every page: warm from the top right, a faint cool from the bottom left. No neon, no coloured glows on text.

## Signature: the ring (`web/components/ring.tsx`)

`RingStage` draws seats around a table: verdigris dashes stream from paid seats into the pot, coral from covered seats, gold from the pot to the receiver (haloed, "receives the pot"). The pot is a gold coin resting on the rim facing the receiver and travelling to them on payout. Reused by the landing hero (`hero-ring.tsx`, scripted loop), the dashboard (`CircleRing`), the create preview and, as `MiniRing`, the circle cards.

The table is a real 3D stage: contact shadow, lacquered table, flows, seats, glass pot and coin sit on separate `translateZ` layers inside a `preserve-3d` container. `base` sets the resting tilt (hero 18°, dashboard 10°, create 14°), `tilt` how far it turns toward the pointer (hero 9°, dashboard 5°, off in the create preview), `depth` the layer spacing. Pointer tilt only runs on fine pointers without reduced motion. The dashboard loading state is the same table: empty seats lighting up in turn. The closing landing section repeats it as a flat orbit seen edge-on, with the coin travelling round.

## Motion

One authored moment per page: the hero loop, the dashboard flows and count-up. Supporting motion: after a client-side navigation the page rises in (CSS `.page-enter`, via `web/app/template.tsx`); the first, server-rendered paint is never hidden, and the landing hero rises in with CSS so it needs no JavaScript. Every entrance, loop and pointer effect is off under `prefers-reduced-motion`; cards on Explore and the landing culture cards tilt toward the pointer with a soft light sweep (`Tilt`, max 5°, inert on touch and with reduced motion); countdown digits roll; confirmed transaction steps draw their check; a failed transaction box shakes once. Expo-out easing (`cubic-bezier(0.16,1,0.3,1)`), content visible by default, `MotionConfig reducedMotion="user"` plus CSS fallbacks stop the loops and flows.

## Browser surfaces

Gold text selection, gold caret, gold focus ring with 3px offset, thin warm scrollbars, `color-scheme: dark`.
