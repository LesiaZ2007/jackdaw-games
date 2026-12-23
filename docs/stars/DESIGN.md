# Chinese Checkers

**Look.** An inlaid walnut marquetry cabinet star after 18th-century Bamberg marquetry tables,
following the site's light and dark modes (`data-look`). Light pairs muted limestone surround
(`#DAD4CF`), dark walnut ink (`#35271F`), warm marquetry face (`#C7ACA0`), dark timber marks
(`#302720`), and russet accent (`#774130`). Dark pairs deep plum-slate surround (`#29232A`), ivory
ink (`#EFE6E1`), aged walnut surface (`#513E38`), cream marks (`#F4E7D7`), and soft sand accent
(`#E4AE89`). Six polished hardstone marbles (`carnelian`, `lapis`, `amber`, `turquoise`,
`amethyst`, `chalcedony`) each carry a distinct rim notch pattern repeated beside their owner and
inside their destination triangle.

**Board and rules.** Full 121-hole six-pointed star in axial hex coordinates. Plays with 2, 3, 4,
or 6 players (5 is refused with a friendly message). Legal moves include single adjacent steps and
multi-hop chains over any occupied adjacent holes. Standard anti-blocking win rule: a player wins
when all 10 holes of their target triangle are occupied and at least one stone there is theirs.

**Controls.** Tap a marble to illuminate every reachable hole, tap a hole (tapping near a hole
selects the nearest), preview the path, and confirm with **Move it**. The previous move's route
and landing rings remain visible on the board.

**Motion.** A picked-up marble hovers over its hole. A move then plays out on a canvas over the board
(`ui/flight.tsx`): the marble rolls a step, or leaps each marble in its way, turning as a real ball
while its shadow falls behind. The marble underneath ducks, and each landing squashes and sends out a
ring. Each leg is one whole turn, so it lands exactly as its still picture shows. Chains speed up as
they get longer (`flight.ts`), and bots wait for the last move to land. The results replay the final
move. With reduced motion, marbles simply change holes.

**Bots.** Three strength levels (`easy`, `normal`, `hard`) evaluate forward progress, straggler
penalties, home evacuation, and hop chains with an anti-reversal guard so bots never stall or loop.
Hard adds a two-ply self-search across top candidate moves.

**Results.** Highlights the winning triangle, lists stones home, stones still out, total moves, and
longest hop chain, and includes a progress chart and highlights.
