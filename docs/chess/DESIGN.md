# Chess

**Look.** A quiet red tile floor surrounds limestone and clay checks. Ivory and walnut figures stand on the board and in the capture trays. Brackets mark the last move. At mate an underline marks the trapped king.

**In 3D.** The board is a slab of pale and clay red stone on a cathedral floor, lit through stained glass; at night the floor and checks turn blue slate. It's a small WebGL2 renderer of our own (`src/ui/scene.ts`, shaders in `paint.ts`, the view in `matrix.ts`), with no 3D library.

- `plan()` in `moves.ts` works out what the pieces do between two positions: glide, hop, topple a captured piece, castle, crown a pawn. A newer move finishes the last one at once, so nothing holds up a fast game or a clock.
- 64 clear buttons lie exactly over the squares for keys and screen readers (`hall.tsx`).
- Pieces must stand out from the squares: pale squares stay darker than the white pieces, the window light is faint on the board itself, white pieces get a darkened edge and black ones a light rim (`uEdge`, `uRim`, `uCalm` and `uSunlit` in `paint.ts`).
- Beside each name: the player's lobby crest with their king in front. Captured pieces sit across from it with a label and no box.
- Frames are drawn only while something moves. A slow device gives up reflections first, then sharpness.
- The flat board is one tap away and remembered on the device (`jackdaw:chess:flat`). Reduced motion, the simplified view and a device without WebGL2 always get the flat board.
- At checkmate or a resignation the loser's king falls, off the board if there's no room on it. Table talk waits for it (`talkLag`).
- Pieces: "Chess Set" by Riley Queen, [Poly Haven](https://polyhaven.com/a/chess_set), CC0, reduced to one 230 KB file (`public/games/chess/set/staunton.bin`). The small pictures beside it are drawn from the same scene.

**Rules.** Standard chess and Chess960 support castling, en passant, promotion, stalemate, threefold repetition, the fifty-move rule and insufficient material. In Chess960 move the king onto its rook to castle. They finish on g and f or c and d, even if one already occupies its destination.

**Clocks.** No clock is the default. Bullet 1+0, Blitz 3+2, Blitz 5+0, Rapid 10+5 and Classical 30+0 give minutes per player plus seconds per move. Each side gets its opening move free and earns the increment. The clock keeps running during draw offers. A flag loses unless the opponent lacks mating material. Only untimed games allow an agreed takeback.

**Bots.** A depth-limited search with a node ceiling, so a move never costs more than a few milliseconds of server time. Easy sees one move ahead.
