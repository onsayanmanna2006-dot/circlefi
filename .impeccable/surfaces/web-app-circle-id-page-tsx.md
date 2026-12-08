---
version: 1
slug: "web-app-circle-id-page-tsx"
primary_target: "web/app/circle/[id]/page.tsx"
related_targets: ["web/app/create/page.tsx","web/app/circles/page.tsx","web/app/me/page.tsx"]
---

# Circle dashboard (/circle/[id])

Mode: Operate (hero screen of the demo video). Task: see the state of one circle at a glance and take the one action the state allows (Join / Pay this round / Trigger payout / Withdraw collateral). Information: ring of members with receiver, paid/unpaid/defaulted per member, countdown to deadline, pot progress (paid / size), payout timeline with stellar.expert testnet links, share-invite link. States: Open, Active (before deadline, all paid, past deadline), Done; wallet disconnected; loading; not found; tx signing → submitting → confirmed / failed.

## Direction contract

THESIS: The circle is the dashboard: the member ring is the primary data display, not a decoration beside a table. Refuses the admin-template grid of stat cards.
OWN-WORLD: Same world as the landing: warm near-black table, gold for pot and receiver, verdigris for paid, coral for defaulted with "collateral used" in words; serif numerals for pot, countdown and round; Inter tabular figures for amounts and addresses.
STORY: A member opens the link, sees whose turn it is, who has paid, how long is left, and presses the single action that is theirs.
FIRST VIEWPORT: Desktop: header row with circle name, terms and share button; left two-thirds the large ring (members around, receiver haloed in gold, status arcs per seat, pot total + round in the centre); right column: countdown, pot progress bar, primary action with tx state, collateral summary. Mobile: ring first, then countdown + action stacked. Timeline below.
FORM: brief-pinned ("a large circular visual: members around a ring, the current receiver highlighted, a paid/unpaid status ring per member, defaulters marked in red"); seed: none (pinned).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
