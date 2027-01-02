# Billiards: a royal table of about 1690

Pocket billiards (pool): eight-ball, nine-ball and cutthroat, for one to six.

## Look

- **The table** is Boulle work: brass and pewter inlaid in tortoiseshell. The frame, both marble
  floors and the cover are cut from photographs of one cabinet by André-Charles Boulle's workshop,
  about 1690 (Cleveland Museum of Art 1949.539, CC0): `frame.webp`, `marble.webp`,
  `marble-dark.webp` in `/games/billiards/`. A flat color stands in until they load.
- **Day:** pale marble, ivory plates. **Dark:** dark marble, ebony plates, a deeper cloth. The lit
  side has the table. Brass is only ever a thin line.
- **Balls** are drawn as turning spheres on one canvas, so numbers and stripes roll with them. The
  cue is an ash and ebony SVG over it. Frames run only while something moves.
- Colors are custom properties in `billiards.css` (prefix `blr`); the canvas reads them from there.
- The table stands up where its box is tall and lies across where it's wide. The room for the
  status line is fixed, so the table keeps its size through a game.

## Playing

- **Touch:** drag to turn the aim (slowly for a finer turn), tap a ball to aim at it, pull the cue
  at the bottom and let go. **Mouse:** point, press on the table and pull back; Escape lets go.
  **Keys:** left and right aim, Shift for bigger turns, up and down set the power, space shoots.
- Aim line: Long (both balls' ways), Medium (where the cue ball meets something), Short (a dotted
  line that grows with the power, and nothing about where it ends).
- The screen plays your own shot at once. The server runs the same shot and its answer decides.

## Rules

- `physics.ts` is a fixed-step simulation (480 steps a second) that uses only `+ - * /` and square
  roots, so every device and the server get the same result from a shot's six numbers. A shot is
  sent once, as those numbers, and every screen plays it out.
- Eight-ball: the first ball sunk after the break decides the sets. Partners take turns in two
  teams. Nine-ball: lowest ball first, the 9 wins. Cutthroat: exactly three, five balls each.
- Any foul gives the next player the cue ball in hand.

## Solo practice

One player gets one untimed rack. Nine-ball sets up nine balls in a diamond.
The other choices set up the usual 15-ball triangle. The aim line still follows
the lobby setting. Break from behind the line, then clear every numbered ball
in any order. The 8 and 9 have no special role.

Every stroke counts, including the break. Hit a ball and, after the break,
sink something or reach a cushion. Missing all balls or sinking the cue ball
is also a foul. Place the cue ball anywhere after a foul. Numbered balls stay
down even on a scratch, including the last ball. Misses and fouls end a run.
The result shows shots, fouls, balls sunk and the longest clean run.
Fewer shots is better. There is no extra stroke penalty.

## Requests

One request a shot. Nobody else sees the aim move, which keeps a table to ordinary polling.

## Bots

A bot lists the pots it can see, plays each out in the same simulation, and picks by level. Its aim
wobbles more on Easy and less on Hard. It waits for the balls to stop first.
