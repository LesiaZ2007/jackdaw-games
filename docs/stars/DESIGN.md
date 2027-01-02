# Chinese Checkers

**Look.** A star of pale marble (slate in dark mode) set in a six-sided board, each side folded down its
middle and inlaid with stars and moons. It lies on a tile floor, seen from straight above so it's as
big as the screen allows. Each point is inlaid in the color of whoever
is on the way there. The six stones are told apart by color and by marking: banded carnelian, flecked
lapis, streaked amber, veined turquoise, chevroned amethyst and ringed chalcedony. Your own point is
always nearest you (`ui/turn.ts`), and names lie in the gaps beside the points. No boxes.

**3D.** `ui/scene.ts` on the shared board engine (`@jackdaw/boards/solid`). The Flat button, reduced
motion, or a device without WebGL shows the same star drawn flat (`ui/star-board.tsx`), whose stones
are pictures of the 3D ones.

**Board and rules.** Full 121-hole six-pointed star in axial hex coordinates. Plays with 2, 3, 4,
or 6 players (5 is refused with a friendly message). Legal moves include single adjacent steps and
multi-hop chains over any occupied adjacent holes. Standard anti-blocking win rule: a player wins
when all 10 holes of their target triangle are occupied and at least one stone there is theirs.

**Controls.** Tap a stone to ring every hole it can reach, tap a hole (a near miss goes to the
nearest that would do something), then **Move it**. Dragging a stone to a hole picks both. The holes
along the last move stay ringed.

**Motion.** A picked stone lifts. A move rolls a step, or leaps each stone in its way, turning once per
leg, while the stone underneath rocks. Chains speed up as they get longer (`flight.ts`), and bots wait
for the last move to land. A filled goal hops, one stone after another. The results replay the final
move.

**Bots.** Three strength levels (`easy`, `normal`, `hard`) evaluate forward progress, straggler
penalties, home evacuation, and hop chains with an anti-reversal guard so bots never stall or loop.
Hard adds a two-ply self-search across top candidate moves.

**Results.** Highlights the winning triangle, lists stones home, stones still out, total moves, and
longest hop chain, and includes a progress chart and highlights.
