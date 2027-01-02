# Reversi

**Look.** Shell and lacquer discs on a jade board that floats on a koi pond. An iris tracks the balance on the score rail and caps the larger share at the finish.

**In 3D.** The jade slab stands in the pond, pale green by day and deep blue at night. Six koi swim under it, and a disc coming down sends a ring across the water. Words over the water get a halo of its color so a passing fish never hides them. The flat board uses a still of the same pond (`pond.webp`, `pond-dark.webp`, taken from the scene). It's drawn by the shared scene in `@jackdaw/boards/solid` (`src/ui/scene.ts` holds only what's Reversi's own). A disc drops and bounces once, then the caught ones hop and turn over away from it, one ring at a time, each with a click. Picking a point shows a see-through disc and lifts the ones it would turn. At the end the winner's discs hop in a wave. The flat board is one tap away and remembered on the device; reduced motion and a device without WebGL2 always get it.

**Rules.** A disc must trap a line. A side with no move passes by itself. Legal moves can be shown or hidden.

**Bots.** They value corners and mobility early and count discs at the end.
