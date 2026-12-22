# Go Fish

Traditional Go Fish dressed as Japanese gyotaku fish prints pressed on muted washi paper.

**Idea.** Each of the thirteen ranks corresponds to one fish or sea creature printed in deep indigo ink (sardine, mackerel, seahorse, flounder, sea bream, puffer, carp, crab, squid, octopus, eel, ray, and swordfish). Completing four of a kind stamps that creature's book with a small square vermilion seal.

**Look.** Light mode sets indigo prints against washi grey-blue paper (`#d6dde1` / `#e8ecef`) with a muted vermilion seal (`#8e352b`). Dark mode moves into deep indigo water (`#121c28` / `#1b2838`) with pale ink typography while keeping playing cards crisp and plain (corner rank, one big suit, and a small faint fish mark).

**Rules.** Standard rules for 2 to 6 players: 7 cards each for 2 to 3 players, 5 cards each for 4 to 6. On your turn, ask one player holding cards for a rank you hold. A hit transfers all cards of that rank and grants another turn. A miss draws one card from the pond; drawing the asked rank grants another turn. Books of four lay down immediately. An empty hand draws one if the pond has cards; otherwise that player sits out. The game ends when all 13 books are made; most books wins, ties shared.

**Hidden information.** Hands and the pond never leave the server except each player's own hand. The table view and public ask log expose only card counts, books made, and whether a draw matched the asked rank. A leak test asserts no card code leaks into table views or public logs.

**Bots.** Bots receive only their own player view and rebuild memory strictly from the public ask log and table counts. Easy forgets most events, Normal retains recent asks, and Hard tracks the entire public log to favor completing books and avoid recent misses.

**Assets.** Seven species (sardine, mackerel, seahorse, flounder, sea bream, puffer, crab) were cut out from generated indigo ink prints to transparent WebPs. The remaining six species (carp, squid, octopus, eel, ray, swordfish) use matching procedural indigo ink-print WebP assets as placeholders until additional prints are generated.
