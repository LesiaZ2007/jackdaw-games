# Casino mode

One lobby plays several casino games in a row for the same play chips. No real money anywhere.

## How it works

- The host opens the casino from the list of games. Everyone gets a pool (1,000 to start; 500, 2,500 and 5,000 are the other choices). Latecomers get the pool too.
- The whole lobby plays one game at a time. When it ends, chips go back to their owners as the game left them and the host picks the next table.
- The host can give everyone 100, 500 or 1,000 more at any time, in a game too. In a poker hand they arrive with the next deal.
- Someone too short to be dealt in watches. The host can choose to stake them again instead: half the pool, when the next game starts.
- Nobody lends chips. Roulette's and Blackjack's house loans, and Poker's starting stack and buy-backs, are for games played on their own.
- Players sit down with different amounts, so a table is won by whoever gained the most there. If nobody comes out ahead, the house wins.
- Stopping a game early keeps what was already won or lost, and gives back a bet still on the table.
- Closing the casino, or dealing a new pool, sweeps everyone's chips away. The host is asked first.

## For a game

A game joins the casino with `GameModule.casino` (`CasinoRules` in `packages/engine/src/contract.ts`):

- `setup` gets `purse`: each player's chips. Some may have none and must be played around.
- `purse(state)` is everyone's chips now, with bets still on the table counted as their owner's.
- `give(state, amount)` hands everyone more, mid-game.
- `least(options)` is the fewest chips that get someone dealt in. `hides` lists options that mean nothing here.
- `casinoTable(ids, gain)` works out the winners, standings and summary.

`apps/web/lib/casino.test.ts` plays whole nights of every such game and checks that no chip appears or goes missing. New games are picked up by themselves.

Separate tables running side by side are not built. The lobby holds one session; tables would need one each.

## Art

The king who keeps the house, the scribe who keeps its books and the arcade over the tables come from the Book of Dice in Alfonso X's _Book of Games_ (Seville, 1283; public domain, Wikimedia Commons). One arch was cut out and its figures painted over, so it can repeat with a game under each.
