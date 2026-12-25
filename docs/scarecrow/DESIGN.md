# Hangman

Guess a phrase letter by letter before seven crows land, alone or as a race over the same phrases. Hangman, with crows instead of a gallows. The package is still called `scarecrow`.

**Look.** A painted field with a wire across it, gray-green by day and moonlit blue in the dark, with the phrase standing on rules in tall wood type. A wrong letter brings a crow down onto the wire. When a phrase is found the letters hop and the crows scatter. When it is lost the crows leave the wire and land on the places nobody filled. A letter that is in the phrase leaves its rule behind on the keys; a wrong one fades. The TV shows each player's rules, filled places and crows, never a letter. The crow is cut from an 18th-century plate by François-Nicolas Martinet, public domain.

**Rules.** One to ten phrases, about anything or one subject. Every place a letter goes is filled at once. The seventh crow ends a phrase. A phrase is worth seven points less one a crow, and nothing when lost; time breaks ties. Once someone finishes, the rest have ninety seconds. Each letter is checked by the server, which sends back only the letters found.

**Taking turns.** With “Players take turns” the players write the phrases. Each turn one of them types a phrase and can add a clue, and everyone else guesses it. The phrase stays on the server and with its writer, and the TV and the guessers see only its rules.

**Writing for each other.** With “Each other” everyone writes a phrase for another player at the same time (90 seconds, then the list steps in), and then everyone guesses the one they were given. Each round you write for somebody new. The writer scores a point for each crow the phrase drew, but nothing when it isn't found. A phrase stays with its writer: its guesser and the TV see only its rules, and not even its length while others are still writing.

**Bots.** They call common letters, and the sharper they are the more often they think of phrases that fit what they can see.
