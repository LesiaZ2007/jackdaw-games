# Three Peaks

TriPeaks, played against the daylight.

**Idea.** TriPeaks stands 28 cards as three peaks and leaves 24 in the pack. So the cards are the mountains and the pack is the day, one card to the hour. The card to match is the number in the sun, which crosses the sky as the hours are turned. When the last hour is gone and nothing fits, it's night.

**Look.** A travel poster cut from flat color. Each card is a slab of rock with a pointed top and two faces. A free one is in the light, and the bright face changes sides at noon; one with others in front of it is in the shade. Every slab reaches the ground, so taking the front ones uncovers more mountain. The three summits have snow. Sky, sun and lit rock run through seven colors from dawn to night (`scene.tsx`); the shade never changes. Suits don't matter in TriPeaks, so there are none, and the ranks can be as big as the slabs. The game has its own day and night and looks the same in light and dark mode. On the cover, the ten slabs of the front row spell the name.

**Rules.** Every card is face up, which makes it a game of planning. Take a free card one higher or lower than the one in the sun; kings and aces meet. The first card of a run is worth 1, the next 2, and so on; turning an hour ends the run. The summits are worth 10, 15 and 25 in the order they're reached. Taking everything adds 5 for each hour left. Days are 24, 20 or 17 hours long.

**Always possible.** `makeDeal` shuffles until `solve`, a search with memory, finds a way to clear the day in the light there is. It takes about 20 ms in summer and 50 ms in winter.

**Requests.** Moves are made on the phone at once and sent in a bunch when an hour is turned, when the day is over, or after five seconds without a move. A day is about 25 requests at most. Each bunch says how many moves came before it, so a resend is never counted twice.

**Secrets.** A phone knows the next two hours, so turning one never waits; the server keeps the rest. Everyone else sees which slabs are gone, the hour and the points.

**Bots.** Easy ones take any card that fits. The others look for the longest run from where they are, the hard ones further.
