# Roulette

A European single-zero Roulette table game for one to ten players, using play chips only (no real money anywhere).

## Rules

- **Setup:** 1 to 10 players. Everyone starts with 100 play chips.
- **Wheel:** Authentic European single-zero wheel order with 37 pockets (0 in verdigris, 18 red in muted madder, 18 black in deep slate blue-black).
- **Options:**
  - **Spins:** 5, 10 (default), or 15 spins.
  - **Betting time:** Off (default), 30 seconds, or 60 seconds per spin.
- **Bets:** All active players wager simultaneously in a single `bet` action (`{ spot, chips }[]`, or an empty list to pass):
  - Straight number `0–36`: pays 35:1.
  - Dozen (`1st 12`, `2nd 12`, `3rd 12`) and Column (`Col 1`, `Col 2`, `Col 3`): pay 2:1.
  - Even chances (`Red`, `Black`, `Odd`, `Even`, `1 to 18`, `19 to 36`): pay 1:1. Zero loses all outside bets.
- **House loan:** When a player finishes a spin with 0 play chips and has not yet borrowed, they receive a one-time loan of 10 play chips (marked `Loan` on the standings). Running dry a second time leaves them watching the remaining spins.
- **Hidden information:** The winning pocket is generated from the injected `Rng` only once betting closes for the spin. No view or state field contains it before then. Other players' bet spots and amounts stay hidden until settlement.
- **Winning:** Most play chips after the last spin wins. Ties share the win.

## Art direction

An illuminated-manuscript Wheel of Fortune set on a dusky blue-green vellum ground (never beige or cream).

- **Wheel.** Dame Fortune turns the eight-spoke wheel from the central medallion. Four small crowned figures ride the cardinal rim positions (reigning, falling, fallen, rising); the active player's figure highlights according to their relative chip standing.
- **Painted pieces** live in `/games/roulette/`: the vellum ground (light and dark), the carved spokes, Dame Fortune's medallion and the four riders. The numbers and pockets stay drawn, so they are always sharp.
- **The wheel first.** Nothing gives the number away before the wheel on that screen stops: the banner, chips, chat line and moment all wait for it. Every result, the last spin too, stays up for 9 seconds or until someone taps on.
- **On a phone** the top of the wheel fills the width while betting, and the whole wheel shows for the spin.
