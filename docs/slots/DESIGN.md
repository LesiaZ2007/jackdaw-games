# Slots

A three-reel machine for one to ten players with play chips only (no real money anywhere).

## Rules

- Everyone has their own machine and the same number of pulls (15, 30 or 50), at their own pace.
- Reels hold 21 symbols: 2 elephants, 1 dragon, 2 birds, 3 falcons, 4 lotuses, 4 fruit bowls, 5 tassels.
- The middle row pays. Three alike: elephant 80, dragon 30, bird 15, falcon 7, lotus 5, fruit 4, tassel 2 times the stake. Two alike from the left give the stake back. An elephant stands for anything.
- One pull in ten the clock strikes and that pull pays double. It's drawn with the reels, so nobody can save a big stake for it.
- A twentieth of every stake goes into a pot shared by the table. Two elephants on the line take it.
- All told about 96 in every 100 chips come back. A test works this out from every possible line.
- Reels are drawn when the lever is pulled, so no view ever holds an outcome early.
- Most won takes the game; if nobody is ahead, the house does (`bankResult` in `packages/chips`).

## Requests

A person's pull is one request. Bots pull up to five times in one move to keep up with whoever is furthest along, so a full table of bots doesn't mean a poll for every spin. The TV sees one pull through before it shows the next.

## Art

The elephant clock from al-Jazari's _Book of the Knowledge of Ingenious Mechanical Devices_ (1206), in the copy of 1315 (The Metropolitan Museum of Art, public domain). The tower is built from the painting's own frieze, arch, columns and carpet, three bays wide, its arches lowered so each drum shows the winning line whole and most of its neighbors. Drums are ruled parchment, with a brass pointer either side of the line that pays. Behind is a wall of star-and-cross tiles. The bird on top turns with every pull, as it did on the real clock every half hour. The symbols are cut from the same page and from the wine-server page of the same book. Not redrawn, and no driver: only the machine and the animal.

## Movement

- The machine has depth: the painting's cut-outs are stacked one behind the other in CSS 3D and seen a little from the right. It rocks when pulled.
- Each reel is a ten-faced drum. A pull turns it a number of whole turns and a half, so the new symbols are put on the far side, out of sight, before they come round.
- When the first two reels could still pay, the third turns 1.3 seconds longer.
- The falcon's head is a lever: drag it down or tap it. The Pull button does the same.
- A win pours coins from the elephant's trunk, more for a better one. They lie on the floor until the next pull.
- With reduced motion the drums and coins go straight to where they end.
