# On Balance

A medieval balance-scale word-matching party game for three to ten players (bots fill).

## Rules

- **Setup:** 3 to 10 players. Each player starts with a hand of 7 original thing cards. A describing card (with two short synonyms) sits on the left pan of the balance scale.
- **Options:**
  - **First to:** 3, 5, or 7 round wins.
  - **Picking:** Rotating judge picks one card, or everyone votes (never for their own card; ties share points).
  - **Timer:** Off by default, or 60 seconds per phase (expired players lay a random card or cast a random vote).
- **Hidden information:** Hands stay strictly server-side (`getPlayerView` exposes only that player's hand). Card ownership stays hidden until after the pick/vote resolves. Entering the pick phase deterministically shuffles the pile so card position never leaks who played what. The recap log records entries only after resolution.
- **Content:** 160 original describing cards (each with two short synonyms) and 520 original thing cards (at most 38 characters, unique, everyday college-friendly topics, no brands or living people).
- **Bots:** Rank cards by shared semantic tags between the describing word and thing cards, with level-scaled randomness via `botChoose`.

## Art direction

A merchant's hand balance hangs before a green millefleurs tapestry. The original illustrations borrow the fine hatching and hand coloring of a 16th-century book of trades.

- **Ground.** Foxgloves, strawberries, and hares frame a quieter center in a study of woven verdure. The daylight version uses moss green and the night version uses deep pine. The tapestry crops to fill the stage.
- **Beam and pan.** Separate transparent cutouts from a sheet of engraved metalwork show pewter with copper trim by day and blued steel with silver edges at night. The beam rotates around its flower boss. Each pan follows its own hook and stays level.
- **Weight.** The same sheet supplies the suspension ring, handle, and blank lead face. Separate crops let the face grow on phones while the handle stays clear of the beam. The word, synonyms, and card text remain live. SVG drawings stand in for missing illustrations.
- **Cover.** An original hand-colored woodcut-style illustration weighs a feather against an iron weight. Both sizes crop the sleeve and pans at the edges and omit lettering.

## When someone has gone

- A result clears by itself after 10 seconds, or anyone at the table can press Next round.
- With no clock chosen, a round still moves on after three minutes without a card, a vote or a judgment. No countdown is shown for it.
- During a vote, nobody is told which card a vote went to: at a table of three it would give away whose card is whose.
- Everyone level at the end is a draw, with no winners.
