# Fish

The team card game also known as Literature or Canadian Fish, for 4, 6 or 8 players. It is not Go Fish.

**Idea.** The fish mosaic from Pompeii: an octopus and a lobster fight in the middle of a sea full of creatures. They are the two teams, and each of the nine sets is one creature.

**Look.** Day is a pale green page with a teal mosaic sea and terracotta accents ("Sea glass"). Night is a warm black sea. All colours are the `--fs-*` variables at the top of `fish.css`; the sea itself is `floor-day.webp` by day and `floor.webp` at night. Each team’s score sits beside its animal.

**Your hand.** The cards you hold are fanned out over the mosaic, above the scores. They are dealt in, a card you win turns over as it lands, and one you’re asked for stands up to be tapped. A phone too short for the fan shows only the rows.

**Rules.** All 54 cards are dealt. The nine sets are 2 to 7 and 9 to ace in each suit, plus the four 8s with both jokers. On your turn, ask a rival for one exact card from a set you hold a card of. If they have it, they tap to hand it over (the table waits for them) and you ask again; a miss passes the turn to the player you asked. Asking for a card you already hold isn't allowed. To declare a set, say which teammate holds each of its six cards. If all six are right your team wins the set, and if any is wrong the other team does. Whoever's turn it was carries on. A player with no cards waits. Five sets win.

**Options.** Declare a set at any time (default) or only on your own turn. Teams are random or chosen by the host.

**Memory.** Remembering is the game, so nothing about an ask outlives the next one: views hold only the latest, chat stays silent, and the recap lists only the declared sets. An ask stays up for at least 3 seconds and a declared set for 5.

**Hidden information.** Each player's view adds only their own hand to the public table. The list of past asks is private server state. A leak test covers views, chat, recap and results.

**Bots.** A bot can't be given old asks through its view, so it answers with an in-process `Recall` and the rules choose its move from the asks it would still remember: 12 on Easy, 30 on Normal and nearly all on Hard. They declare only on their own turn. A phone can't send a `Recall`.
