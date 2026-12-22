# Landlord

A three-player climbing card game based on Dou Dizhu ("Fight the Landlord").

## Rules

- **Deck:** 54 cards (standard 52 plus Small Joker and Big Joker). Suits do not affect play.
- **Rank order:** 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K, A, 2, Small Joker, Big Joker.
- **Deal & Bidding:** 17 cards to each player and 3 held in the kitty (hidden during bidding). Players bid 1, 2, or 3, or pass. A bid of 3 ends bidding immediately. If all pass, the hand redeals; after two redeals the first bidder must bid at least 1. The highest bidder becomes the landlord, reveals and takes the kitty (20 cards), and leads first. The other two players form the farmer team.
- **Combinations:** single, pair, triple, triple with single, triple with pair, straight (5+ consecutive singles, max A), pair straight (3+ consecutive pairs, max A), airplane (2+ consecutive triples, max A) with none, singles, or pairs, four with two singles or two pairs, bomb (4 equal), rocket (both jokers).
- **Tricks:** Match the type, sequence length, and total card count with a higher main rank to beat the play. A bomb beats any non-bomb or lower bomb; the rocket beats everything. Two consecutive passes clears the table so the last player leads fresh.
- **Scoring:** Base stake is the winning bid (1–3). Each bomb or rocket doubles the stake. A spring (landlord wins before either farmer plays, or farmers win after only the landlord's opening lead) doubles the stake again. If the landlord wins, they collect `+2 * stake` and each farmer pays `-stake`; if the farmers win, it reverses. Scores carry across 3, 6, or 9 hands.

## Hidden information

Each player's hand stays on the server and is omitted from every other player's view and from the table view. The kitty stays hidden until bidding concludes and the landlord is assigned.

## Art direction

Song dynasty blue-green landscape painting (_qinglu shanshui_). Warm grey silk ground with muted malachite green and azurite blue mineral tones in light mode, deep blue-green night with silk-colored cards in dark mode. The landlord is marked with a small square carved seal; farmers carry a plough mark.

The whole table lies on a stretch of Wang Ximeng's handscroll _A Thousand Li of Rivers and Mountains_ (1113, Palace Museum), `/games/landlord/scroll.webp`. The photograph is CC0 from Wikimedia Commons (`A Thousand Li of Rivers and Mountains Section 1.jpg`), cropped and resized. Dark mode dims the same picture. Cards are plain; the jokers are a sun and a moon.
