# Renju — Connected Pearls

## Visual Direction

Renju ("connected pearls") is styled as a shallow mother-of-pearl lacquer tray resting on a silk tapestry cloth.

- **Day (Celadon Linen):** surround `#ced6d0`, cloth `#27484c`, board `#d7d0c4`, grid `#3f3a34`, ink `#1f2422`, accent `#8c3b32`, Black pearl `#191c22`, White pearl `#f3ede2`.
- **Night (Indigo Lacquer):** surround `#141923`, cloth `#0d1824`, board `#54646b`, grid `#1d2329`, ink `#e7e1d5`, accent `#d48f6e`, Black pearl `#14171d` with `#8c98a1` rim, White pearl `#e6dfd2`.
- **Art:** the tray rail is cut from _The Peach Blossom Spring_, a 14th-century lacquer screen with mother-of-pearl (Cleveland Museum of Art 1978.2, CC0), and the cloth is _Dragons Chasing Flaming Pearls_, silk tapestry (1988.33, CC0). Files: `/games/renju/tray.webp`, `/games/renju/cloth.webp`, and `/games/renju/cloth-dark.webp`. Every layer declares a flat background color fallback so the board remains readable without textures.
- **Motion:** CSS 3D tray tilt paired with one DPR-capped (max 2) 2D canvas overlay for pearl drops (340 ms with damped bounce), four-in-a-row threat threads (280 ms), winning five-pearl cord lift (1600 ms), loss settle (900 ms), draw parallel cords (700 ms), and new-game flip (650 ms). Reduced motion snaps immediately to the final state.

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
