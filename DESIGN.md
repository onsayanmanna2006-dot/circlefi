# CircleFi design system

The world: a lacquered table at night with a circle of people around it and the pot in the middle. Dark because the owner pinned it; warm because the subject is savings and gold (altın günü literally means "gold day").

Tokens live in `web/app/globals.css` (`@theme`); use the Tailwind names below, never raw hex in components.

## Colour

Dark graphite is the default; `[data-theme="light"]` swaps the same tokens (toggle in the header, remembered in `localStorage`, set before first paint by an inline script in `layout.tsx`). Token names are historical.

| Token | Dark | Light | Job |
|---|---|---|---|
| `ink` / `ink-2` / `ink-3` | `#1c1d20` / `#25262a` / `#2e2f34` | `#f2f4f1` / `#e9ece7` / `#dfe3dc` | page, panels, inputs |
| `line` / `line-2` | `#35363b` / `#4b4c53` | `#d2d6cf` / `#b8bdb4` | hairlines, borders |
| `paper` / `paper-2` / `paper-3` | `#f2f4f1` / `#b4b7b2` / `#8f928e` | `#1c1d20` / `#55585d` / `#686b70` | primary, secondary, tertiary text |
| `gold` | `#ffc928` sunshine | `#8a6400` amber | money, the pot, the receiver |
| `accent` / `on-accent` | `#ffc928` / `#1c1d20` | `#1c1d20` / `#f2f4f1` | primary button fill and its text |
| `coral` | `#ff7a6b` | `#c0392b` | missed round, collateral used, errors |

Rules: yellow means money or "your next move". State is never colour alone: every paid / unpaid / defaulted mark also has a pip, a dashed stroke or words.

## Type

Inter for everything (`font-display` is Inter at weight 500, tracking -0.03em). IBM Plex Mono only for amounts, addresses and counts (`tnum`).

## Shape and material

- Pills (`rounded-full`) for buttons, chips and segmented controls; 16-28px radii for panels.
- Thin `line-2` outlines, no shadows. The header is frosted (`bg-ink/90 backdrop-blur`).
- The landing (`web/components/halo/landing.tsx`) is a video hero card, info cards, two marquees and the payout-modes card. The reference videos are grayscaled and dyed sunshine with a `mix-blend-multiply` overlay; the "Savings that bloom" card draws a coin tree in SVG.

## Signature: the ring (`web/components/ring.tsx`)

`RingStage` draws seats around a table: verdigris dashes stream from paid seats into the pot, coral from covered seats, gold from the pot to the receiver (haloed, "receives the pot"). The pot is a gold coin resting on the rim facing the receiver and travelling to them on payout. Reused by the landing hero (`hero-ring.tsx`, scripted loop), the dashboard (`CircleRing`), the create preview and, as `MiniRing`, the circle cards.

The table is a real 3D stage: contact shadow, lacquered table, flows, seats, glass pot and coin sit on separate `translateZ` layers inside a `preserve-3d` container. `base` sets the resting tilt (hero 18°, dashboard 10°, create 14°), `tilt` how far it turns toward the pointer (hero 9°, dashboard 5°, off in the create preview), `depth` the layer spacing. Pointer tilt only runs on fine pointers without reduced motion. The dashboard loading state is the same table: empty seats lighting up in turn. The closing landing section repeats it as a flat orbit seen edge-on, with the coin travelling round.

## Motion

One authored moment per page: the hero loop, the dashboard flows and count-up. Supporting motion: after a client-side navigation the page rises in (CSS `.page-enter`, via `web/app/template.tsx`); the first, server-rendered paint is never hidden, and the landing hero rises in with CSS so it needs no JavaScript. Every entrance, loop and pointer effect is off under `prefers-reduced-motion`; cards on Explore and the landing culture cards tilt toward the pointer with a soft light sweep (`Tilt`, max 5°, inert on touch and with reduced motion); countdown digits roll; confirmed transaction steps draw their check; a failed transaction box shakes once. Expo-out easing (`cubic-bezier(0.16,1,0.3,1)`), content visible by default, `MotionConfig reducedMotion="user"` plus CSS fallbacks stop the loops and flows.

## Browser surfaces

Gold text selection, gold caret, gold focus ring with 3px offset, thin warm scrollbars, `color-scheme: dark`.
