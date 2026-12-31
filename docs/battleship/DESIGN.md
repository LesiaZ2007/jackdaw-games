# Battleship: design

2026-10-25. Classic Battleship for exactly two players, including a person against a bot.
The name stays Battleship, with a credit to Hasbro and Milton Bradley on the detail page.
It uses Jackdaw's lobby.

## How it plays

Each player hides a fleet on a 10×10 chart the other cannot see. Columns are A–J, rows
1–10, and a cell is `row * 10 + column` (A1 is 0). The fleet is the classic one:

| Ship       | Squares |
| ---------- | ------- |
| Carrier    | 5       |
| Battleship | 4       |
| Cruiser    | 3       |
| Submarine  | 3       |
| Destroyer  | 2       |

Ships lie horizontal or vertical. By default they may not touch, not along an edge and
not at a corner: at least one water square stays between any two ships. With Ships set to "Can
touch" they may lie side by side. They may not overlap or
leave the chart. A placement that would touch is refused. Both fleets are placed in
secret. When the second fleet locks, one player is drawn to fire first.

In One shot, a hit earns another shot. That includes a hit which sinks a ship while any
of the fleet remains. A miss ends the turn. The shot that sinks the last ship ends the
battle, and does not offer another shot. Salvo stays one volley per turn: every square
resolves, then the other player fires, even when the volley was all hits. The bot
follows the same rule, because it is only asked while it is the player to act.

A miss leaves two foam rings on the water. A hit burns: a shell hole with a fire in it, on
the deck of your own ship, or on the open water of a sea whose ships you can't see. A ship is
named and drawn only on the shot that sinks it, and then it lies under the water.

## Options (Jackdaw's options panel)

| Key         | Label      | Choices                     | Default  |
| ----------- | ---------- | --------------------------- | -------- |
| `firing`    | Firing     | One shot, Salvo             | One shot |
| `spacing`   | Ships      | Apart, Can touch            | Apart    |
| `turnTimer` | Turn timer | Off, 30 seconds, 60 seconds | Off      |

One shot fires a single square. A hit lets you fire again. A miss passes the turn.
Sinking the last ship ends the game.

Salvo is the old variant from the same family. On your turn you fire once for each of
**your** ships still afloat (five at the start, one fewer each time one of yours is
sunk). You name the whole volley, then every square resolves, even if the enemy fleet
goes down partway through. The turn passes after the volley, hits or not. A volley
that sinks the last ship ends the battle.

The turn timer is one shared clock. While placing, it is a single deadline from the
start of the game; anyone still laying a fleet has one dealt for them, then firing
begins. During firing it resets each turn. Out of time, a legal shot (or a full salvo)
is fired at random and marked late. `validateOptions` refuses any table that is not
exactly two players.

## Phases

`place` → `fire` → `show` (6.5s, `SHOW_MS`) → `over`.

The show beat keeps the winning volley on the charts long enough for the shot to land
and the last ship to go down. `getResult` stays null until that timer fires, even when
the turn timer option is Off. `waitingOn` is empty during the beat. The timer id is
`show`.

## Hidden information

Hits and misses are public. A sunk ship's name, direction and cells are public.

Any square of a ship that has not been fired at stays off:

- the opponent's `getPlayerView`
- `getTableView` (and therefore the TV)
- the chat

The owner's view is the only place an unsunk fleet is listed (`ships`). The recap may
carry a `secret` such as "Hit the cruiser." for a hit that did not sink anything.
`announce` pushes the public sentence only. When the battle is over, `result.reveal`
holds both fleets; that is the first time the ships that were never sunk are drawn.

Animations use the same public volley and the same wrecks. A chart the other player or
the TV can see is never given an unsunk hull. The leak tests move an unhit ship and
require the table view and the opponent's view to stay identical.

## The bot

`bot` places with `dealFleet` and then aims only from the marks on its own chart
(blank, hit, miss, sunk). It prefers squares beside a hit that has not sunk a ship,
especially the ends of a line, and otherwise searches a checkerboard (`r + c` even),
because the shortest ship is two squares. Below Hard it sometimes guesses. It never
reads the opponent's ships. An all-bot game, including the show timer, is in
`bot.test.ts`.

## Ended early

`partialResult` is null before any shot. After that, the leader is whoever has sunk
more ships, then whoever has more hits. A tie on both is a draw. The highlight
"Sharpest eye" is awarded only once a ship has gone down. On a finished game its value
is `1000` minus the winner's shots, so fewer shots rank higher.

## Screens

Every screen shows the same sea table (`ui/sea.ts`, one canvas): two charts in white trays on
a teal table, with model ships that ride the swell. Shells arc across, a miss throws up a
splash, a hit burns and smokes, and a sunk ship goes down. The table runs to the edges of the
screen. There is a day look and a night look.

`ui/camera.ts` holds the view. An upright phone shows one sea nearly flat, so a square is easy
to pick, with the edge of the other in sight; a swipe or a tap on a fleet moves to the other.
The table leans back while a shell crosses, then settles. Wider screens, and a phone on its
side, show both seas side by side. A late frame never makes the view jump: it moves at most
34 ms' worth each time it draws.

To fire, tap a square, or hold and slide to aim and let go. Ships are placed by tapping or
dragging, and a ship in hand shows where it would land. The canvas has a hidden grid of
buttons over the same squares for the keyboard and for screen readers. Buttons are at least
44px; the squares themselves are smaller on a narrow phone, because ten share its width.

Marks, wrecks and fleet lists change only when the shell that caused them comes down
(`ui/shown.ts`). With reduced motion everything settles at once.

Spectators and the TV see shots and wrecks during play, never a ship still afloat. A shell from
a fleet the screen can't see starts from one fixed point off that sea's edge. The results show
both fleets on the same table. The lobby keeps an etching of ships at anchor.

## Testing

- Rules: a water square between ships, an edge touch refused, a corner touch refused,
  a one-square gap allowed, overlap, off the chart, both must lock, the first shot is
  drawn, a second placement is refused, a hit keeps the turn and leaves the rest of
  the ship blank, a miss passes, a sink that is not the last ship keeps the turn and
  reveals the wreck, the shot that sinks the last ship ends the battle with no extra
  shot, repeat and out-of-turn shots, the show beat then the result and highlight,
  salvo size after you lose a ship, an all-hit salvo still passes, the place timer
  and a timed shot that follows the same hit rule.
- Hidden information: moving an unhit destroyer does not change the table or the
  other player; chat does not name a ship until it sinks; the recap secret is not in
  the views; eight random games, including secret moves.
- Bot: all-bot games for one shot and salvo, with and without the timer, a check that
  the bot aims from its own chart, and that it is asked again after its own hit and
  not after its miss.
