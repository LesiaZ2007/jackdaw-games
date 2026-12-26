# Cornerstones

A corner-to-corner inlaid marble tile-laying game for two to four players.

## Rules

- **Board:** 20×20 floor for 3–4 players (corners `(0,0)`, `(19,0)`, `(19,19)`, `(0,19)`). 14×14 floor for 2 players with starting points `(4,4)` and `(9,9)`.
- **Pieces:** Each player receives all 21 free polyomino pieces of 1 to 5 squares (89 squares total).
- **Placement:** A player's first piece must cover their assigned corner or starting point. Every later piece must fit on empty squares, touch at least one square of their own stone diagonally (at a corner), and never touch their own stone orthogonally (along an edge). Touching other players' stones along edges or corners is allowed.
- **Auto-pass & End:** A player with no legal placement passes automatically. The game ends when no player can place a piece.
- **Scoring:** Minus 1 per unplaced square left in the tray; `+15` bonus for placing all 21 pieces; `+5` additional bonus (`+20` total) if the final piece placed was the single Unit square. Highest score wins; ties shared.

## Art direction

**Look.** A Cosmati pavement: five roundels joined by bands of small triangles, faint in pale marble, lying in a room paved with soft green stone (moonlit in dark mode). Each piece is one slab of stone with its edges cut at a slant. Every stone has its own inlay, so color is never the only cue: porphyry has lozenges, serpentine triangles, ochre rings and slate blue stripes. It's seen from straight above, so the square floor is as big as the screen allows.

**Screens.** On a phone the floor is as wide as the screen, with the pieces below it, a size at a time. Wider screens have the floor on the left and all 21 pieces beside it. Nothing is boxed: players and pieces lie on the ground.

**3D.** `ui/scene.ts` on the shared board engine (`@jackdaw/boards/solid`). One player's pieces never touch along a side, so each patch of a stone on the board is one piece, and the scene works out which from the board alone. The Flat button, reduced motion, or a device without WebGL shows the same floor as an SVG (`ui/parts.tsx`).

**Controls.** Tap a piece and it hangs over somewhere it fits, or drag it out of the tray. Tap the floor to send it there, or drag anywhere on the floor to move it along, so a finger needn't cover it. Turn, Flip and Place do the rest; arrow keys, R, F and Enter do the same from a keyboard. Gold under a piece means it fits. One that doesn't is see-through with crosses under it, and the reason is written out.

**Motion.** A held piece glides, turns round its middle and flips like a page. Yours drops from where it hung; anyone else's is brought in from their own corner. The last one laid has a pale edge. At the end the winner's stones ripple out from their first corner.
