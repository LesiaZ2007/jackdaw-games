# Slots

A three-reel machine for one to ten players with play chips only (no real money anywhere).

## Rules

- Everyone has their own machine and the same number of pulls (15, 30 or 50), at their own pace.
- Reels hold 21 symbols: 2 elephants, 1 dragon, 2 birds, 3 falcons, 4 lotuses, 4 fruit bowls, 5 tassels.
- The middle row pays. Three alike: elephant 100, dragon 40, bird 16, falcon 8, lotus 5, fruit 4, tassel 2 times the stake. Two alike from the left give the stake back. An elephant stands for anything.
- A twentieth of every stake goes into a pot shared by the table. Two elephants on the line take it.
- All told about 93 in every 100 chips come back. A test works this out from every possible line.
- Reels are drawn when the lever is pulled, so no view ever holds an outcome early.
- Most won takes the game; if nobody is ahead, the house does (`bankResult` in `packages/chips`).

## Requests

A person's pull is one request. Bots pull up to five times in one move to keep up with whoever is furthest along, so a full table of bots doesn't mean a poll for every spin. The TV sees one pull through before it shows the next.

## Art

The elephant clock from al-Jazari's _Book of the Knowledge of Ingenious Mechanical Devices_ (1206), in the copy of 1315 (The Metropolitan Museum of Art, public domain). The tower is built from the painting's own frieze, arch, columns and carpet, three bays wide, with a reel behind each arch. The bird on top turns with every pull, as it did on the real clock every half hour. The symbols are cut from the same page and from the wine-server page of the same book. Not redrawn, and no driver: only the machine and the animal.
