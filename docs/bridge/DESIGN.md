# Bridge

Four players, two pairs, contract bridge as it is played at a kitchen table.

## Look

The table is Monet's _Bridge over a Pond of Water Lilies_ (1899, Metropolitan Museum of Art, public domain): sunlit by day, moonlit blue by night, with a few petals drifting across the pond. The brushwork is softened a little so cards and panels stay easy to read on top of it. The title is in Shippori Mincho. Panels are flat paper by day and deep pond blue by night, with a dark water-lily red for whoever's turn it is, the contract and the main button.

Thirteen planks run under the scores, one per trick. Each pair fills them from its own end, and a red post marks where the contract is made.

Bidding uses the cards of a real bidding box: each player's calls lie overlapped in front of their own seat, white for bids, green for a pass, red and blue for double and redouble, with the highest bid ringed. Your keys, the hint and the call buttons share one tray. The dummy lies at its owner's seat. When you play its cards it is a fan you can tap; when you are defending it is laid out by suit, trumps first, at the side on a wide screen.

## Motion

- The deal goes round from the dealer face down, and your cards turn over as they land. It plays only for a new deal, not when a page is reloaded partway through.
- A call slides in from its seat; yours comes up from the tray. When the auction ends, the winning bid travels to the contract plaque and the rest are cleared away.
- The dummy is laid down card by card from its owner's name.
- A played card is tossed in an arc. When the trick is over the winning card stands out, the four close into a pile and go to the winner, and then the plank drops.
- With reduced motion, all of it is instant.

The fuller card motion is `lively` on the shared card `Table`; other card games keep the plain slide unless they ask for it.

## Rules

- A full auction: bids, pass, double and redouble. It ends after three passes. A deal everyone passes is dealt again.
- The first of the winning pair to name the suit is the declarer; their partner's hand goes face up after the first card is led, and the declarer plays both.
- If a computer player wins the auction and its partner is a person, that person plays the hand, so nobody sits out against bots.
- **Four deals** or **Eight deals** use duplicate scoring, with vulnerability going round by deal. **Rubber** counts trick points toward game, first pair to two games, without honors.
- After each deal all four hands are laid out for 11 seconds.

## Help for new players

With hints on (the default), the game counts your points, explains what a bid says before you make it, and explains everyone's last call. Hints never use a hidden hand: they read only the calls everyone heard.

## Bots

Bots bid a simple natural system: five-card majors, a 15 to 17 point no trump, Stayman, weak twos, takeout doubles. In the play they deal out the hidden cards many ways that fit what they have seen, play each one through, and pick the card that does best on average. Easy tries 6 deals, Normal 50 and Hard 160. They see only their own seat's view.

## Hidden information

A player's view holds their own hand, plus the dummy's once it is down. The table view holds the auction, the trick and the dummy. Hands are shown to everyone only once the deal is scored. A test checks every view through whole matches.
