# Cornerstones

A corner-to-corner inlaid marble tile-laying game for two to four players.

## Rules

- **Board:** 20×20 floor for 3–4 players (corners `(0,0)`, `(19,0)`, `(19,19)`, `(0,19)`). 14×14 floor for 2 players with starting points `(4,4)` and `(9,9)`.
- **Pieces:** Each player receives all 21 free polyomino pieces of 1 to 5 squares (89 squares total).
- **Placement:** A player's first piece must cover their assigned corner or starting point. Every later piece must fit on empty squares, touch at least one square of their own stone diagonally (at a corner), and never touch their own stone orthogonally (along an edge). Touching other players' stones along edges or corners is allowed.
- **Auto-pass & End:** A player with no legal placement passes automatically. The game ends when no player can place a piece.
- **Scoring:** Minus 1 per unplaced square left in the tray; `+15` bonus for placing all 21 pieces; `+5` additional bonus (`+20` total) if the final piece placed was the single Unit square. Highest score wins; ties shared.

## Art direction

A Cosmati pavement: five roundels joined by bands, drawn faintly in the marble under the grid. Each piece is one solid slab with a dark cut line around its edge only, so shapes read at a glance. Every stone has its own inlay, so color is never the only cue: porphyry has lozenges, serpentine triangles, ochre rings and slate blue stripes. Pale marble by day, deep green marble by night. The board is a single SVG; taps and drags are worked out from the pointer, and arrow keys, R, F and Enter do the same from a keyboard.
