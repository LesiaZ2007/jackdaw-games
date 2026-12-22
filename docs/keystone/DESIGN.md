# Keystone

A word hunt in seven letters, one of which has to be in every word. It plays like the Spelling Bee, as a race.

**Idea.** The letter every word needs is what a keystone is to an arch. So the seven letters are the seven stones of an arch, the keystone at the top. The word being spelled stands in the doorway, and each word found is a brick in the wall the arch stands on. On the TV everyone's wall goes up side by side, with the clock in the doorway.

**Look.** A carved stone arch in front of a hill town, painted like the edge of a manuscript. Each of the seven stones holds a letter, cut into it, and the keystone is the only red one. Red only ever means the keystone, Enter, or a word with all seven letters. The word being spelled stands in the doorway. By day the fields are pale green; in the dark it's a deep blue evening.

**Rules.** Four letters or more, any letter as often as you like, the keystone in each word. Four letters score 1, longer words a point a letter, and all seven letters 7 more. At the end, words only one player found count double. Alone, half of the points in the everyday words is a win.

**Words.** 240 puzzles, each with 20 to 45 everyday words and at least one that uses all seven letters. The words come from ENABLE (public domain), without slurs and crude words. SCOWL says which are common enough to count toward the goal; the others are accepted too. Its notice is in `WORD-LIST-COPYRIGHT.txt`.

**Requests.** A phone gets a salted hash of every word, so it can say yes or no at once. Words are sent together seven seconds after the first (and kept through a reload), when the phone is put away, and just before the end: at most eight or nine requests a minute, and none while nothing is found. The server checks every word itself, takes them for three seconds after the end, and ignores ones sent twice.

**Secrets.** Others see how many words someone has, how long they are, and the points. The words come out at the end.

**Bots.** They know the everyday words and find 22, 42 or 72 percent of them, more in longer games, short ones first.
