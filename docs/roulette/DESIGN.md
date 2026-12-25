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
- **Hidden information:** The winning pocket is generated from the injected `Rng` only once betting closes for the spin. No view or state field contains it before then. A player's bets are shown to the table once they place them, as at a real one; bets still being laid out stay on their own phone.
- **Winning:** Most play chips after the last spin wins. Ties share the win.

## Art direction

An illuminated-manuscript Wheel of Fortune set on a dusky blue-green vellum ground (never beige or cream).

- **Wheel.** A carved bowl seen from in front and above, drawn flat in one SVG: circles become ellipses and heights move up the page, so it stays sharp and cheap to turn. Fortune sits on a stepped throne in the middle. Six riders stand around the rim like figures in a pop-up book: one reigns, two climb, two lose their hold and one has fallen. Your chips decide which rider wears the halo and is you; nobody does while the table is level.
- **Ball.** It runs against the wheel, drops off the track and hops into its pocket, which always stops at the front, nearest the player.
- **Table.** A dyed cloth with its layout in pale line, red and black as gilt-edged cartouches. Round chips fly from the rack and pile up on the spots. A laptop shows a real table stood on end in a carved rail (threes going down, dozens and even bets beside them). It stays up through the spin: winning piles are paid and the rest swept. A falling and a climbing rider mark 1 to 18 and 19 to 36; a phone has Groups and Numbers. Every number your bets cover gets a brass stud on the wheel. Other players' placed bets lie on the board as small chips with their crest.
- **Painted pieces** live in `/games/roulette/`: Fortune, the six riders and the diapered ground (light and dark). Figures are cut from the Wheel of Fortune in the 12th-century _Hortus Deliciarum_, known from a 19th-century copy (public domain, Wikimedia Commons). The four who cling to the painted wheel keep the piece of its rim they hold, because it crosses in front of them. Pockets, numbers and wood stay drawn, so they are always sharp.
- **The wheel first.** Nothing gives the number away before the wheel on that screen stops: the banner, chips, chat line and moment all wait for it. Every result, the last spin too, stays up for 9 seconds or until someone taps on.
- **On a phone** the wheel fills the width, centered, so the winning pocket at the front always shows.
