# Kings

LinkedIn's Queens, called Kings, for 1 to 15 players in Jackdaw's lobby (2026-10-26:
"choose the size of the board, play by yourself or race your friends in one, five, 10 puzzles
(slider between 1-20), generate random puzzles").

## Rules

An N×N board is cut into N colored regions. Place N kings: one in every row, every column and
every region, and no two touching, not even at a corner. Boards run from 5×5 to 10×10.

## Puzzles

`src/puzzle.ts` makes every puzzle fresh from the session's rng, and each has exactly one answer:

1. Lay out an answer: one king a row and a column, none touching.
2. Grow a region out from each king, a square at a time from a random region's edge (regions
   grow at different rates, so some are long and thin and some broad).
3. While a second answer exists, hand one of its squares to a neighboring region (keeping every
   region in one piece and every king of the first answer in place). A board that won't settle
   is thrown away.
4. Shuffle the region numbers, so a color says nothing about where its king is.

About 55 ms on average at 10×10 (230 ms at worst); 11×11 takes seconds, so 10 is the largest.
Puzzles are made when the first player reaches them, so a 20-puzzle race doesn't hold up Start.

## The race

Everyone gets the same puzzles in the same order. Marks stay on the phone (kept per puzzle in
`sessionStorage`). Where your kings are goes to the server a moment after you stop tapping
(`progress`), and a finished board is sent as `solve`, which the server checks. The table only
ever says how many kings each player has placed; where they are goes to players who have finished
every puzzle, so they can watch the rest (2026-10-26: "once done with your puzzles enter spectate
mode and you can see others' progress"), and to the TV when one person plays alone. Most puzzles
solved wins; the quickest to get there breaks a tie. Once someone has solved them all, the rest get
two minutes (`CLOSE_MS`). Alone it ends when the last puzzle is solved. Ending early saves the race
so far.

Bots work a puzzle the way a person does: kings go down over the puzzle's time, smallest region
first, now and then one in the wrong square of the right region, so the TV and anyone watching see
them build up. The time is per square of board (about 0.9 s at Easy, 0.5 s at Normal, 0.3 s at
Hard), varied each puzzle, and slips get rarer with the level.

## Hints

Only when one person plays alone, and only if the lobby option _Hints when alone_ is on (it is by
default). Two plaques sit under the board: **Hint** and **Show a mistake**. The reasoning runs on
the phone (`src/hints.ts`), so nothing about the answer is sent anywhere new; the phone only tells
the server a hint was used (`hint`), and the server refuses that in a race or with hints off. The
table never sees hints, so they're never on the TV or in someone else's race.

A hint is a short note under the board, a ring around the square it's about, and a light shade over
the squares that explain it. It stays until the board changes. _Show a mistake_ rings the first
wrong mark in red, or says "No mistakes so far." (which isn't counted). If the board has a mistake,
Hint asks you to put that right first. Hints used are counted per puzzle and shown in the results
(the summary line says ", 3 hints", and the results card has a Hints line); a run with none reads
as before.

Hints try the simplest deduction first: a row, column or color with one square left; crossing
out what a king rules out; a color that fits in one row or column (or the other way around);
then a square where a king would leave another color, row or column with nowhere to go. Only if
none of those finds anything does it fall back to pointing at the king's square in a color. A
mistake is a king in the wrong square (or two kings that rule each other out), then a cross where
a king belongs.

## Look

A woven Franco-Flemish millefleurs tapestry heading above a muted linen grid, with light and dark
modes following the site's choice (`data-look`). Light pairs pale sage-teal surround (`#D2DDDB`),
deep teal ink (`#1B3436`), linen surface (`#DDE4DE`), dark spruce marks (`#203639`), and madder
rose accent (`#854251`). Dark pairs deep slate-teal surround (`#182A2D`), pale ink (`#E1EBE6`),
slate linen (`#33494B`), ivory marks (`#F2EDE0`), and dusty rose accent (`#E69A98`).

The woven tapestry hanging (`/games/kings/hanging.webp`) sits uncropped inside the dark woven-teal
TV race heading (so the castle roofs are always visible) and above final standings; the castle
detail (`/games/kings/castle.webp`) sits at the right end of the phone heading. Ten muted dyed
regions are separated by heavy seams and subtle weave hatching so no region depends on color alone.
The crown-and-cross mark is preserved crisp over flat fills. Race titles use compact blackletter
(`--ff-sho-header`), and clocks and times use plain lining figures (`--font-body`, tabular lining
numerals).

A tap crosses a square out, a second places a king, a third clears; dragging crosses out a run.
Clashing kings show a madder-rose hatch and border. Auto-cross (per device) faintly crosses out
what your kings rule out. Undo, Clear and Auto-cross share one compact row under the board on a
phone with compact player rows so the board uses maximum width; on a laptop they stack beside the
board aligned to its height.

The TV gives every player a card: their place, clock, the puzzle they're on, a crown for each king
placed, and a stamp when they solve one. Past eight players each card puts its board beside the
rest. Phones watching, and players who have finished, get the same cards with the kings drawn in.
The results give tied players equal billing, list everyone's solved count and elapsed time, highlight
the fastest split on each puzzle, and show every solved board.

## Platform addition

The lobby's options panel draws a number option whose range is 10 or more as a slider with − and

- beside it (Kings' puzzles, 1 to 20). It saves when the slider is let go.
