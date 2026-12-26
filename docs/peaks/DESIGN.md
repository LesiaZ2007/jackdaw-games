# TriPeaks

TriPeaks, played against the daylight.

**Idea.** TriPeaks stands 28 cards as three peaks and leaves 24 in the pack. So the cards are the mountains and the pack is the day, one card to the hour. The card to match is the number in the sun, which crosses the sky as the hours are turned. When the last hour is gone and nothing fits, it's night.

**Look.** Sunset over mountains in the mist. The mountains are the drawing from a section of Wang Ximeng's _A Thousand Li of Rivers and Mountains_ (1113, Palace Museum; CC0 photograph from Wikimedia Commons), with its color taken out (`hills.webp`). The sun sinks behind them as the hours are turned, and two bands of mist drift slowly past. The cards are ordinary playing cards with the shared woodcut courts and suit marks, as large as the screen allows: side by side on a wide screen, overlapping on a phone. Cards behind others are dimmer; ones that fit the card in play stand raised with a gold edge. A card taken flies in an arc to the card in play, and the next hour turns over off the pack. Suits don't matter, so they're only given out on the screen (`suitsOf`).

**Rules.** Every card is face up, which makes it a game of planning. Take a free card one higher or lower than the one in the sun; kings and aces meet. The first card of a run is worth 1, the next 2, and so on; turning an hour ends the run. The summits are worth 10, 15 and 25 in the order they're reached. Taking everything adds 5 for each hour left. Days are 24, 20 or 17 hours long.

**Always possible.** `makeDeal` shuffles until `solve`, a search with memory, finds a way to clear the day in the light there is. It takes about 20 ms in summer and 50 ms in winter.

**Requests.** Moves are made on the phone at once and sent in a bunch when an hour is turned, when the day is over, or after five seconds without a move. A day is about 25 requests at most. Each bunch says how many moves came before it, so a resend is never counted twice.

**Secrets.** A phone knows the next two hours, so turning one never waits; the server keeps the rest. Everyone else sees which cards are gone, the hour and the points.

**Bots.** Easy ones take any card that fits. The others look for the longest run from where they are, the hard ones further.
