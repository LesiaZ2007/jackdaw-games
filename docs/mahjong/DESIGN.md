# Mahjong — Design Notes

## Overview

A beginner-friendly four-player simplified Hong Kong Mahjong game set on a scholar's table in old lacquer inlaid with mother-of-pearl. Every rule and button uses plain English first, with the traditional name after (for example, "three of a kind (Pung)", "four of a kind (Kong)", "run (Chow)").

## Palette & Materials

- **Light theme:** pale celadon silk brocade (`#c6d0c4` / `#d3dcd1`) with a quiet woven cloud pattern, framed in walnut fretwork (`#4a3728` / `#322419`).
- **Dark theme:** near-black lacquer (`#0e1315` / `#151c1f`) with fine muted mother-of-pearl inlay of plum branches and stylized clouds, framed in ebony-walnut with a hairline pearl border (`#6d8489`).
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

## Scoring Table (Zero-Sum, Cap 6 Points)

Points double the base payment (`base = 2 ** min(points, 6)`):

- Win off discard (or robbing a kong): discarder pays `2×base`, other two pay `1×base`, winner gets `4×base`.
- Self-draw: all three others pay `2×base`, winner gets `6×base`.

| Pattern          | Points  | Note                                                             |
| ---------------- | ------- | ---------------------------------------------------------------- |
| Plain hand       | 0       | No minimum points required                                       |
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
- who is eligible to claim a discard or who has already answered during a claim window (`waitingOn` returns all three non-discarder seats for the whole window; `seq` does not bump until the window resolves)

When nobody at all can claim a discard, the claim window is skipped immediately.

## Beginner Coach

Pure functions in `src/coach.ts`:

- `shanten`, `usefulTiles`, `analyzeDiscards`, `explainDiscard`, `suggestDiscardTile`
- `evaluateClaim` (plain description + worth-it judgment)
- `groupHandForDisplay` (Sets / Almost / Loose)
- `findWinDecompositions`, `isWinningHand`

The platform renders `helper` (goal, 5-step tour with `at` selectors, and `now(view, me)`). Claim buttons, grouped hand labels, the large "Mahjong! You win" button, and the end-of-hand set-by-set points breakdown are always visible; a compact **Suggest** button toggles marking the recommended discard tile on request.

## Layouts

- **Phones (320×600 and 375×667, `fit: true`, `edge: true`):** zero scrolling, compact square wall table on top, actions/claims in the middle, two rows of 7 large tiles (≥ 44px wide at 375px, ≥ 40px wide at 320px, corner numbers ≥ 11px).
- **Laptops (≥ 1024px):** square lacquer table on the left, seats and controls on the right, full 14-tile hand in a single bottom row.
- **TV (1920×1080, 1440×900, 960×540):** `var(--vh, 1vh)` units, large central table with shrinking walls, face-down hands along all four edges, face-up exposed melds.
