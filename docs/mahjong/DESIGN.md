# Mahjong — Design Notes

## Overview

A beginner-friendly four-player simplified Hong Kong Mahjong game set on a scholar's table in old lacquer inlaid with mother-of-pearl. Every rule and button uses plain English first, with the traditional name after (for example, "three of a kind (Pung)", "four of a kind (Kong)", "run (Chow)").

## Palette & Materials

- **Light theme:** pale celadon silk brocade (`#c6d0c4` / `#d3dcd1`) with a quiet woven lattice-and-cloud pattern, framed in walnut fretwork (`#4a3728` / `#322419`).
- **Dark theme:** near-black lacquer (`#0e1315` / `#151c1f`) with fine muted mother-of-pearl inlay in the same lattice, framed in ebony-walnut with a hairline pearl border (`#6d8489`).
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

The platform renders `helper` (goal, 5-step tour with `at` selectors, and `now(view, me)`). Claim buttons, grouped hand labels, the large "Mahjong! You win" button, and the end-of-hand set-by-set points breakdown are always visible; a compact **Suggest** button toggles marking the recommended discard tile on request.

## The table

`src/ui/table.tsx` draws the whole table as one SVG, so nothing can overlap at any size: a fretwork frame (the edge of whoever is to move is inlaid red), hands face down along each edge with open sets beside them, the wall two tiles high shrinking from both ends, discards in rows on each player's side, and the newest discard large in the middle.

A win can only be called self-drawn right after drawing. Taking a tile for a set and then holding a finished hand doesn't count until the next draw.

## Layouts

- **Phones (320x600 and 375x667):** rivals, table, choices, then two rows of at most seven tiles (42px wide at 320, 46px and up from 360). Choices open upward over the table's near edge, so nothing else moves.
- **Laptops (1024px and up):** the table on the left, rivals and choices on the right, the hand in one row.
- **TV:** the table fills the height, with two players on each side.
