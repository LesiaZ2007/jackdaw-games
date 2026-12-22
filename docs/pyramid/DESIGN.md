# Pyramid

Pair-to-13 solitaire framed as Egyptian New Kingdom faience tiles and carved limestone, about 1300 BC.

**Idea.** Twenty-eight cards stand in a seven-row pyramid above a twenty-four-card stock and single waste pile. Remove uncovered pairs summing to 13, or clear uncovered Kings alone. Play solo with Undo and Hint, or race up to eight players across the same deals using `@jackdaw/race`.

**Look.** Light mode pairs cool-warm grey-buff limestone (`#c4c3b9` / `#d6d4ca`) with glazed Egyptian faience turquoise (`#2a6e78`) and lapis blue inlay (`#213a5e`). Dark mode shifts to lapis night (`#131d2c` / `#1b293e`) with pale faience glaze (`#69b2bc`). Card backs and the top border strip use a photographed-style faience lotus tile (`tile.webp`), over a calm carved limestone relief texture (`relief.webp`). Cards stay plain (corner rank and one big suit). Selecting a card lifts it and updates the status line with the exact partner value needed (for example, `8 needs a 5`).

**Rules.** A pyramid card is free when both cards beneath it are removed. Uncovered pyramid cards can pair with each other or with the top card of the waste pile; Kings clear alone with one tap. Choose 1, 2, or 3 passes through the stock. Each pyramid card removed scores 5 points; waste cards cleared score 2 points; clearing the entire pyramid adds 50 points plus 10 per unused pass and 1 per stock card remaining. When no legal moves remain after the final pass, the board ends honestly and reports the cards left.

**Deals.** `makeDeal` tests shuffles with a bounded memoized depth-first solver (`solve`) for up to 24 attempts, recording whether the chosen deal was proven winnable. If none finishes within the search budget, the deal is still playable and flagged honestly in the result.

**Solo Undo and Hint.** Solo players can undo moves locally before flushing or send an `undo` action to the server. Hint picks a strong currently legal move and outlines the card(s) with a short explanation in the status line. Multiplayer disables Undo and shares race progress via the public table view only.

**Requests and secrecy.** Player views reveal stock cards only two ahead of the highest drawn index so drawing never waits on the server. Table views contain only public progress bitmasks, counts, passes, and points.
