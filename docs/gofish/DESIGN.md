# Go Fish

Out at sea: everyone sits along the horizon with a line in the water, and the fish are below.

**Idea.** Thirteen fish swim in the sea, one for each rank: angelfish (A), mackerel, cowfish, sea bream, plaice, puffer, goldfish, moray eel, lionfish, stingray (10), triggerfish (J), mahi-mahi (Q) and swordfish (K). Picking a rank in your hand lights up its fish. Collecting all four cards hauls that fish up, large, and hangs it on your line, so the sea shows the score. The only other text is one line saying what just happened and how many cards are left.

**Look.** Pale evening sky over teal water by day (`#f5e6cf`, `#7fb3b4`), a violet sky over deep teal at night (`#333a55`, `#234955`), with one coral for the button and whoever's turn it is. The fish keep their own colors. They lie still, and only drift slowly into the room left when one is caught.

**Layout.** One scene sized in container units. `--sky` is the height of the horizon, `--foot` the hand and button, `--deep` the water between them. Free fish are set out in rows (`rowsOf`), threes and twos on a tall screen and up to five across otherwise, below the band where catches hang (`--band`). On a phone a large hand takes two overlapping rows.

**Rules.** Standard rules for 2 to 6 players: 7 cards each for 2 to 3 players, 5 cards each for 4 to 6. On your turn, ask one player holding cards for a rank you hold. A hit transfers all cards of that rank and grants another turn. A miss draws one card from the pond; drawing the asked rank grants another turn. Books of four lay down immediately. An empty hand draws one if the pond has cards; otherwise that player sits out. The game ends when all 13 books are made; most books wins, ties shared.

**Hidden information.** Hands and the pond never leave the server except each player's own hand. The table view and public ask log expose only card counts, books made, and whether a draw matched the asked rank. A leak test asserts no card code leaks into table views or public logs.

**Bots.** Bots receive only their own player view and rebuild memory strictly from the public ask log and table counts. Easy forgets most events, Normal retains recent asks, and Hard tracks the entire public log to favor completing books and avoid recent misses.

**Assets.** The fish are cut from the hand-colored plates of Marcus Elieser Bloch's _Allgemeine Naturgeschichte der Fische_ (1782-1795), public domain, scanned by the New York Public Library and on Wikimedia Commons.
