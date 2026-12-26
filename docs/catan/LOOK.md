# Catan's look

An island cut from an old hand-colored sea chart and stood on the table (chart 2026-12-23, tilted
island 2026-12-25).

- **Nothing on the island may hide what you play with.** No scenery, building or ship ever covers a
  road, a building, a harbor's plaque or a number. Scenery stays inside its own land, and pieces
  are always drawn over it.
- **Telling the land apart comes next.** Each land has one clear color with a detail of a 1519
  atlas painted lightly over it, and paper cut-outs of what it gives: woods, flocks, wheat, a brick
  kiln, peaks. The color and the number must stay readable on a phone; the painting gives way first.
- **The island** is tilted like a board seen from your chair, on engraved cliffs with sand and pale
  shallows round them. It is flat drawing, not 3D: `island/project.ts` places everything. It lies
  in layers (sea, land, raised lands, pieces, spots), so a new road never redraws the land.
- **Pieces** are paper too: a thick cream cut edge and an ink line, with roofs, banners and paving in
  the player's color. Houses have stepped gables; cities are three towers behind a wall.
- **Building shows.** A house pops up like a pop-up book, a city unfolds in its place, a road is laid
  stone by stone from your end, joined roads shine, paying lands rise, cards fly, and the robber
  hops over and stomps. It never holds up a turn, and simplified view and reduced motion skip it.
  Cards in the air show only what everyone may know, and on your own phone your own cards.
- **Sound** is made in the browser (`island/sound.ts`), with a button to turn it off.
- **The sea** is green-blue vellum with rhumb lines (`rhumbs.svg`, `rhumbs-dark.svg`), drawn as the
  background behind the board. By night it's deep teal and the lands are a shade down.
- **The lobby** moors each player's painted ship round the island, with the crest on the sail and a
  pennant in the color the seat builds in. The fifth and sixth seats sail the first two, turned.
- **Art**: Nautical Atlas of the World, folios 2 and 6 (1519), Library of Congress, public domain.
  The robber is a hooded figure from Christoph Weiditz's Trachtenbuch, 026-027 (1529), Wikimedia
  Commons, public domain.
