# Tetra

Falling panes of stained glass, for one to eight players. Versus (last one standing, rubble thrown at each other), Sprint (forty rows) and Blitz (two minutes).

## Look

- A church wall of limestone with a pointed stone window for every player. The panes are cut from photographs of medieval glass and set in lead; rubble is grey limestone. Fills are flat, with no gradients or glows.
- Behind each well stands a real grisaille window. It lights one row for every two rows cleared, so a forty-row Sprint lights all of it.
- Wells are dark in both looks. The wall follows day and dark.
- Colors by shape: I gold, O sky, T red, S white, Z violet, J green, L blue.
- Sources, all Cleveland Museum of Art (CC0): 1919.1.1, 1927.436 (walls), 1954.149, 1954.150, 1955.71, 1959.334.a (rubble), 1977.89 (the window behind), 2024.171.1.

## Playing

- On the glass: drag to slide, tap a side to turn, pull down to bring it down, flick down to drop, flick up to hold. A pad stands under the window on touch screens (split to both thumbs on a phone on its side), and a keyboard works on a laptop.
- `Controls` sets how fast a held key slides, and the sound.
- Red blocks in the left jamb are rubble on its way: one block a row.
- After topping out, the phone shows your own well for a moment, then everyone still playing.

## How it runs

- Each phone plays its own well at 60 frames a second (`ui/runner.ts`) on the shared rules (`sim.ts`), and reports the whole well with a running total of what it threw and used, so a lost or repeated report changes nothing.
- Reports go out every 0.9 to 1.5s with rivals or a TV, and every 12s alone. A phone makes about 90 requests a minute in Versus and about 10 alone.
- Computer players run on the server at 0.8, 1.3 or 2.1 pieces a second by level.
- Every window is sized by one CSS length, `--cell`.
