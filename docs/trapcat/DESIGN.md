# Trap the Cat

**Look.** A quiet terracotta garden courtyard bordered by mossy latticework. Warm terracotta and sandstone hex tiles rest on thick masonry slabs under a subtle tilt so the board has physical depth. Blocked tiles stand taller as dark carved slate stones with an incised cross mark, distinguishing them by height, silhouette, relief, and value. The illustrated tabby stands upright and glides smoothly between tiles. Dusk dark mode cools the courtyard to deep pine-slate while keeping tiles readable.

**Rules.** An 11×11 odd-r pointy-top hex field with the cat starting in the center and 24 scattered stone walls (guaranteed to leave at least two center neighbors at distance 4). Each turn, place a wall on an open tile; then the cat steps one hex toward the nearest edge. The round ends immediately as soon as the cat is surrounded with no path to an edge, or when the cat steps onto any edge tile.

**Modes.** `Together` (1 to 6 players) puts everyone on the same side placing walls against the garden cat (`easy`, `normal`, or `hard`). `Someone is the cat` (2 to 6 players) rotates one player into the cat role each round; escapes score 1 for the cat, and traps score 1 for every wall builder.

**Cat AI.** Multi-source BFS from every open edge computes exact shortest distances and the number of shortest paths through every tile. Easy errs randomly 38% of the time; Normal picks any shortest-path step; Hard picks among shortest-path steps with the greatest number of alternative routes.

**Phone input.** Because 11 hexes across are smaller than 44px on narrow phones, tapping anywhere on or near the board selects the nearest legal open hex using post-tilt screen coordinates, previews it staged, and waits for the 48px `Place it` (or `Move here`) button to confirm. Only `onClick` is used.

**Layout.** Fits `320×600` and `375×667` without scrolling (`fit: true`, `edge: true`), expands into a two-column courtyard and ledger on laptops and TVs, and keeps a single inter-round timer deadline between rounds in `Someone is the cat`.
