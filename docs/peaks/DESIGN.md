# TriPeaks

TriPeaks, played against the daylight.

**Idea.** TriPeaks stands 28 cards as three peaks and leaves 24 in the pack. So the cards are the mountains and the pack is the day, one card to the hour. The card to match is the number in the sun, which crosses the sky as the hours are turned. When the last hour is gone and nothing fits, it's night.

**Look.** The three peaks are one painting: a section of Wang Ximeng's _A Thousand Li of Rivers and Mountains_ (1113, Palace Museum; CC0 photograph from Wikimedia Commons, `scroll.webp`). Each card is a slice of it with its rank on a paper slip, so taking cards takes the landscape apart. Cards behind others lie under a flat veil, free ones are in the light, and ones that fit stand raised with a red slip. The cards use all the room there is, up to 150px wide. A card taken flies in an arc to the card in play, the next hour turns over off the pack, a red seal is pressed where each summit stood, and the silk behind (`ink.webp`) goes from morning to dusk as the hours pass. The card in play sits between the two ranks that go on it.

**Rules.** Every card is face up, which makes it a game of planning. Take a free card one higher or lower than the one in the sun; kings and aces meet. The first card of a run is worth 1, the next 2, and so on; turning an hour ends the run. The summits are worth 10, 15 and 25 in the order they're reached. Taking everything adds 5 for each hour left. Days are 24, 20 or 17 hours long.

**Always possible.** `makeDeal` shuffles until `solve`, a search with memory, finds a way to clear the day in the light there is. It takes about 20 ms in summer and 50 ms in winter.

**Requests.** Moves are made on the phone at once and sent in a bunch when an hour is turned, when the day is over, or after five seconds without a move. A day is about 25 requests at most. Each bunch says how many moves came before it, so a resend is never counted twice.

**Secrets.** A phone knows the next two hours, so turning one never waits; the server keeps the rest. Everyone else sees which slabs are gone, the hour and the points.

**Bots.** Easy ones take any card that fits. The others look for the longest run from where they are, the hard ones further.
