# Renju — Connected Pearls

## Visual Direction

Renju ("connected pearls") is styled as a shallow mother-of-pearl lacquer tray resting on a silk tapestry cloth.

- **Day:** a red lacquer board `#a8412d` with gold inlaid lines `#edcf98`, on celadon `#ced6d0`.
- **Night:** oxblood lacquer `#5a1f1f` with old gold `#c39a5e`, on indigo `#141923`.
- **Pearls:** flat print, each with two bands of nacre along its shaded side and one light. Three tints, so no two neighbors look quite alike. The last one played has a gold ring.
- **Art:** the tray rail is cut from _The Peach Blossom Spring_, a 14th-century lacquer screen with mother-of-pearl (Cleveland Museum of Art 1978.2, CC0), and the cloth is _Dragons Chasing Flaming Pearls_, silk tapestry (1988.33, CC0). Files: `/games/renju/tray.webp`, `/games/renju/cloth.webp`, and `/games/renju/cloth-dark.webp`. Every layer declares a flat background color fallback so the board remains readable without textures.
- **Dragon:** `/games/renju/dragon.webp` is the blue dragon of that same tapestry, cut from its ground and brightened.
- **Motion:** a pearl drops, knocks twice on the lacquer and rings it, and the pearls around it are nudged and roll back (620 ms). Four in a row are strung on a gold cord that runs behind them, each hopping in turn. At a win the cord strings the five, the others stand back, and the dragon flies down the line, its body following its head, lighting each pearl with a flame as it passes; it is gone in under 4 of the 5.2 seconds before the results. The board lies flat, so its lines stay true. Reduced motion keeps the cord and flames and leaves out the rest.

## Rules

- 15×15 board (`0..224`, row-major top-to-bottom), coordinates `A–O` (including `I`) and `1–15` bottom-to-top. Center (`tengen`) is `H8` (index `112`).
- Black moves first and wins only with an **exact five** in a row. Overline (6+), double-four (4-4), and double-three (3-3) are forbidden for Black unless the same move completes an exact five.
- White wins with **five or more** in a row and has no forbidden moves.
- Forbidden Black moves are rejected with a clear error message. The optional `showFouls` setting (on by default) marks forbidden crossings for Black on Black's turn.
- Openings:
  - **Free** (default): no placement restriction on moves 1–3.
  - **Pro**: move 1 (Black) at `H8`; move 2 (White) inside `G7–I9`; move 3 (Black) outside `F6–J10`.
  - **Swap2**: seat one places three opening pearls (B, W, B); seat two chooses Black, chooses White, or adds two more pearls (W, B) so seat one chooses Black or White.
- Two consecutive passes or a full board without five in a row ends the game as a draw.

## Bot Notes

- Candidate generation restricts moves to empty cells within Chebyshev distance 2 of existing pearls (respecting opening bounds and filtering Black's forbidden moves).
- Uses the injected `Rng` for all randomized choices (no `Math.random`).
- Budgets use `deepen()` from `@jackdaw/boards`:
  - **Easy:** immediate win, blocks immediate five ~70% of the time, weighted jitter pick among top 6 candidates.
  - **Normal:** immediate win/block, shallow VCF (depth 4, 8 ms / 1,200 nodes), depth-2 negamax (24 ms / 3,500 nodes).
  - **Hard:** immediate win/block, VCF (depth 6, 10 ms / 4,000 nodes), iterative-deepening negamax (depth up to 5, 35 ms / 12,000 nodes).
