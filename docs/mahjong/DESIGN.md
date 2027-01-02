# Mahjong — Design Notes

## Overview

A beginner-friendly four-player simplified Hong Kong Mahjong game set on a scholar's table in old lacquer inlaid with mother-of-pearl. Every rule and button uses plain English first, with the traditional name after (for example, "three of a kind (Pung)", "four of a kind (Kong)", "run (Chow)").

## Palette & Materials

- **Light theme:** pale celadon ground with a real cloud-patterned silk on the table: a Chinese sutra cover of the 1500s (`silk.webp`), in a walnut frame with a thin inlay.
- **Dark theme:** near-black ground with a real tray for a table: Ryukyuan lacquer of the 1600s, inlaid with grape leaves in mother-of-pearl (`tray.webp`). Its middle is dimmed so the tiles stay easy to read.
- **Tiles:** bone face (`#e8e5da` light / `#dad6c9` dark) with a jade-grey bamboo back edge showing below and to the right (`#4d6b5d` / `#354c41`).
- **Accents:** muted vermilion seal (`#8e3b2e`) reserved for the Win button, active turn mark, and newest raised discard; muted jade (`#2f5e4f`) for coach suggestions and worthwhile claims.
- No gradients, no glows, no pill buttons, no italics.

## Tile Artwork & Credit

Tile faces come from `apps/web/public/games/mahjong/tiles.webp` (1080×640 transparent sprite sheet, 9 columns × 4 rows):

- Row 1: Characters 1–9
- Row 2: Dots 1–9
- Row 3: Bamboo 1–9
- Row 4: East, South, West, North winds, Red dragon, Green dragon, White dragon (blank cell; drawn with a thin blue frame inside the bone face)

Credit: public-domain (CC0) `riichi-mahjong-tiles` set by FluffyStuff.

Tabletops: The Metropolitan Museum of Art, public domain. "Tray with Design of Grape Leaf" (2019.193.46) and "Sutra Cover with Clouds and Auspicious Symbols" (2011.221.18).

## Rules (Simplified Hong Kong Style)

- **Seats & deck:** exactly 4 seats (bots fill), 136 tiles, no flowers. Counter-clockwise play. East starts with 14 tiles; the other three start with 13.
- **Winning hands:** four sets (three or four of a kind, or a run of three in one suit) plus a pair; seven pairs; or thirteen orphans. No minimum points required to win.
- **Claims on a discard:** win > three/four of a kind (Pung/Kong) > run (Chow, only from the player right before you).
- **Special actions:** concealed kong, added kong, robbing the kong, replacement tiles drawn from the tail of the wall, exhausted wall = draw.
- **Dealer rotation:** dealer stays on a win or a draw.
- **Options:**
  - Length: One hand (default) or East round (until all four seats have lost the deal once).
  - Claim time: 8 s, 15 s (default), or No limit.
  - Western numbers on tiles: On (default) or Off.
  - Wild tile defaults to Off. Saved hands without an indicator play as before.

## Wild tile

This is a house rule for the simplified Hong Kong game. The
[Wuhan rules](https://mahjongpros.com/blogs/how-to-play/beginners-guide-to-wuhan-mahjong)
describe turning up an indicator after the deal and advancing one rank, wrapping 9 to 1.
The [Fuzhou rules](https://mahjongpros.com/blogs/how-to-play/beginners-guide-to-fuzhou-mahjong)
describe substituting a wild in a winning hand and excluding it from calls.
Our honor cycles and scoring follow the rules below.

- Set aside the last wall tile face up after dealing. It cannot be drawn or
  claimed. That leaves 82 draws. Each new hand gets its own indicator.
- The next rank in the same suit is wild, with 1 after 9. Winds cycle East,
  South, West, North, East. Dragons cycle red, green, white, red.
  Bonus tiles are never wild. This game has no flowers or seasons.
- All four copies can stand for any ordinary face in the concealed hand,
  including the pair, seven pairs and thirteen orphans. Two wilds can make
  a pair and three can make a set. Substitutions can repeat a face even
  when all four physical copies are accounted for.
- A discarded wild stays in the discard row. Nobody can take it, even to win.
  Wilds cannot enter a claimed run or three, or any declared four, even as
  their printed face. A natural added kong can still be robbed. A held wild
  can help win on that tile or on a regular discard.
- For a win, try the groups containing the first ordinary tile and spend
  wilds on missing faces. Stop at the first match for eligibility. For scoring,
  compare readings by uncapped steps using the represented faces, then cap
  the best one as usual. The result shows those faces in the winning sets.
- The table shows the indicator and the wild face. Only the owner sees marks
  on held wilds. Suggestions keep wilds and count the indicator as seen.

## Scoring Table (Zero-Sum, Cap 6 Steps)

Each step below doubles the base payment (`base = 2 ** min(steps, 6)`). Screens never call these steps points: they show ×2, ×4, ×8, and "points" always means what a player wins or pays.

- Win off discard (or robbing a kong): discarder pays `2×base`, other two pay `1×base`, winner gets `4×base`.
- Self-draw: all three others pay `2×base`, winner gets `6×base`.

| Pattern          | Steps   | Note                                                             |
| ---------------- | ------- | ---------------------------------------------------------------- |
| Plain hand       | 0       | No minimum required                                              |
| All one suit     | +6      | Same suit, no winds or dragons                                   |
| Mostly one suit  | +3      | One suit mixed with winds or dragons                             |
| All threes       | +3      | Four threes/fours and a pair                                     |
| Dragon three     | +1 each | Three or four of a kind in Red, Green, or White dragon           |
| Own wind three   | +1      | Three or four of a kind in your seat wind                        |
| Round wind three | +1      | Three or four of a kind in the round wind                        |
| All concealed    | +1      | No open sets claimed from others                                 |
| Self-drawn       | +1      | Drew the winning tile yourself                                   |
| Seven pairs      | +4      | Seven pairs, no open sets                                        |
| Thirteen orphans | +6      | One of each 1, 9, wind, and dragon, plus one duplicate           |
| Last tile        | +1      | Final wall tile, replacement tile, robbed kong, or final discard |

## Hidden Information Guarantees

The public `TableView` and `waitingOn()` never expose:

- other players' hands
- the wall tile order (only remaining count and front/tail draw counts)
- concealed kongs' tile kinds or ids (only owner sees them in `myMelds` until the hand ends)
- who is eligible to claim a discard or who has already answered during a claim window (`waitingOn` names nobody while a discard can be claimed, so phones that can't claim don't sound an alert; `seq` does not bump until the window resolves)

When nobody at all can claim a discard, the claim window is skipped immediately.

## Beginner Coach

Pure functions in `src/coach.ts`:

- `shanten`, `usefulTiles`, `analyzeDiscards`, `explainDiscard`, `suggestDiscardTile`
- `evaluateClaim` (plain description + worth-it judgment)
- `groupHandForDisplay` (each Three, Run, Pair and Almost on its own, then Loose)
- `findWinDecompositions`, `isWinningHand`

The platform renders `helper` (goal, guided tour with `at` selectors, and `now(view, me)`). Claim buttons, grouped hand labels, the large "Mahjong! You win" button, and the end-of-hand set-by-set points breakdown are always visible; a compact **Suggest** button toggles marking the recommended discard tile on request.

## The table

The table is drawn in perspective on a canvas, with solid tiles: bone faces, bamboo backs, one shared shadow.

- `src/ui/scene.ts` says where every tile sits, from the public view alone, and what has to move between two views. A hidden tile has no kind and a made-up name there. It is plain data and has tests.
- `src/ui/draw.ts` is the camera and the drawing. The camera tilts between 44 and 74 degrees until the table fills its space, so a tall phone looks down on it more.
- `src/ui/table.tsx` runs the canvas. It redraws only while something moves.

Movement follows the game: the wall is stacked and dealt, a drawn tile leaves the wall, a thrown one tumbles from its owner's hand into the middle, the one before it moves to its row, and a taken tile flies from the middle to its new set. When several turns arrive at once they play one after another. With reduced motion the table simply changes.

The edge of whoever is to move is inlaid red, and the panel in the middle shows the winds and how much wall is left.

A win can only be called self-drawn right after drawing. Taking a tile for a set and then holding a finished hand doesn't count until the next draw.

## Layouts

- **Phones (320x600 and 375x667):** rivals, table, choices, then two rows of at most seven tiles (42px wide at 320, 46px and up from 360). Choices open upward over the table's near edge, so nothing else moves.
- **Laptops (1024px and up):** the table on the left, rivals and choices on the right, the hand in one row.
- **TV:** the table fills the height, with two players on each side.
