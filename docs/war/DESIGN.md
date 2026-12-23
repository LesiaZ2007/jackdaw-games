# War

A classic simultaneous card battle for two to four players, framed on a six-panel Japanese folding screen.

## Rules

- **Setup:** 2 to 4 players. A shuffled 52-card deck is dealt evenly. Aces are high.
- **Options:**
  - **Length:** Quick (most cards after 26 clashes, default) or Full (until one army holds all 52 cards, capped at 300 clashes).
- **Clashes:** Active players flip their top card together (`March` commits 1 clash; `March 5` commits up to 5 clashes in a row). Highest card wins the pot, which is shuffled via the injected `Rng` before returning to the bottom of the winner's deck to avoid infinite loops.
- **War:** A tie triggers War. Each tied army puts up to 3 face-down stakes (keeping at least 1 card to flip) and turns 1 deciding card face up. Repeated ties escalate again until one army wins the entire pot.
- **Hidden information:** Nobody sees any deck order or face-down stakes. Views expose only card counts and the current clash's face-up cards.

## Art direction

An Edo-period six-panel folding battle screen in ink and mineral pigments (grey-green mist bands, distant mountain ink washes, pine silhouettes, indigo, madder rust, celadon sage, slate plum). No gold or yellow anywhere.

- **Moving front line.** Each army occupies a horizontal span of the six panels proportional to its share of the 52 cards, populated with ashigaru banner ranks and distinct _mon_ crests. Wars raise taller banners and display taiko drums at the front line.
- **Painted pieces** live in `/games/war/`: the landscape (light and dark), a marching rank for each of the four armies, and the war drum. Each army's ground is measured in percent of the screen, so the front line is true at any size.

## Fair play

- Once someone has marched, an army that hasn't is sent by itself after 20 seconds, so a phone that has gone dark can't hold up the battle.
- After a tie breaks, armies that fell out of it keep their first card on show, faded: it no longer counts.
- Everyone level at the end is a draw, with no winners.
