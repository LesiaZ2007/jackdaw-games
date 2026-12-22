# Concentration

**Look.** A Flemish bestiary tapestry laid over woven linen damask. Card backs carry a plum, slate-indigo, dusty rose, and antique brass motif; faces reveal illustrated medieval animals on muted slate-indigo plates. The linen ground shifts from warm stone taupe in daylight to deep aubergine-slate after dark.

**Rules.** Turn over two face-down cards. A match keeps both cards, adds them to your row, and gives you another turn. A mismatch pauses so everyone can see both cards, then turns them back face down and passes the turn. Sizes are Small (12 cards, 6 pairs), Medium (20 cards, 10 pairs), and Large (32 cards, 16 pairs). Solo play tracks tries and elapsed time. For 1 to 8 players.

**Turn pause.** Both match and mismatch pauses use the engine's single timer deadline (`1750ms` for a match, `2300ms` for a miss) so every screen sees the same reveal before cards turn back or clear.

**Hidden info.** `deck` and `memory` exist only in server state and are stripped from both `getPlayerView` and `getTableView`. Face-down slots carry only `'down'`, never a face index or portrait identifier.

**Bots.** Easy, Normal, and Hard bots use an in-process `Recall` action that cannot be forged over JSON. On the server, `applyAction` reads from a bounded `memory` of publicly flipped cards (last 3 for Easy, 8 for Normal, 18 for Hard, plus the engine's slip rate). Matched pairs are removed from memory once cleared.

**Layout.** Fits `320×600` and `375×667` without scrolling (`fit: true`, `edge: true`), centering the final row when 32 cards sit 6-across on phones. Wide screens and TVs lay out 4×3, 5×4, and 8×4 grids alongside the player rows and clock. Cards turn in 3D unless reduced motion is requested.
