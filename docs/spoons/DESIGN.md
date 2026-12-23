# Spoons

A fast simultaneous-beat card race for three to eight players (bots fill open seats).

## Rules

- **Setup:** 3 to 8 players. Each active player receives 4 cards from a standard 52-card deck. One fewer carved wooden spoon than active players sits in the center ring.
- **Options:**
  - **Beat length:** 5, 8 (default), or 12 seconds per pass beat.
  - **Letters to lose:** 3 (`S-P-O`) or 5 (`S-P-O-O-N`, default).
- **Beats:** Every beat, all active players pick 1 card to pass left simultaneously. When all pick (or when the beat timer expires, passing a random card for anyone unpicked), hands shift left together while one fresh card enters from the draw deck and the last player's card goes to the discard pile (reshuffled as needed).
- **Grabbing:** A player holding four of a kind may grab a spoon to start the race. Anyone else who sees the grab races to tap any open spoon.
- **Fairness over polling:** Each phone measures its own reaction time in ms from when it first rendered the grab phase. The server clamps reported times strictly to at least 120 ms and no longer than real elapsed server time since the grab began. The round settles once all active players grab or after 6 seconds.
- **Letters and false grabs:** The slowest grabber (or anyone who fails to grab in time) takes a letter. Grabbing with no four of a kind before a grab has started is a false grab: that player takes a letter and play continues (re-dealing cleanly if the penalty eliminates them). Last player left wins.
- **Hidden information:** All hands, the draw deck, discard pile, and pending passed cards remain strictly server-side.

## Art direction

A smoked oak banquet table viewed from above with a faded blue cloth runner, moss green accents, and pewter trim.

- **Love spoons.** Seven distinct carved handle motifs inspired by 17th to 19th century Welsh wooden love spoons (heart, chain links, wheel, twin keys, twisted stem, diamond lattice, and anchor). Grabbed spoons slide outward from the ring toward the rim.
- **Painted slots.** `ART_SLOTS` in `src/ui/artwork.tsx` starts empty so SVG renders cleanly with zero missing-image requests until final art ships.
