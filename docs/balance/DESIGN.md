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

A tall medieval balance scale inspired by a painted book of trades, rendered in layered engraved SVG over a quiet slate-green wool tapestry scattered with muted millefleurs blossoms. The describing word sits as a lead weight on one pan; played cards rest on the other. The beam tips smoothly toward the card under consideration and settles downward with the winning pan on reveal. Oatmeal card stock, pewter metalwork, and muted plum accents work cleanly in both light and dark themes.
