# Three Peaks

TriPeaks, played against the daylight.

**Idea.** TriPeaks stands 28 cards as three peaks and leaves 24 in the pack. So the cards are the mountains and the pack is the day, one card to the hour. The card to match is the number in the sun, which crosses the sky as the hours are turned. When the last hour is gone and nothing fits, it's night.

**Look.** An ink-wash mountain scroll (`ink.webp`) above blank silk, with a single image tinted for both light and dark modes. Cards are flat tiles set in Jost with no suits. Covered cards sit muted on celadon; free cards show a raised lip; playable cards get the accent edge and slight lift. Beside the current rank sit both neighboring ranks (wrapping king to ace), and Next hour is emphasized when no card fits. Clearing a day reveals three summit seals and spare hours; nightfall leaves remaining cards visible and counted.

**Rules.** Every card is face up, which makes it a game of planning. Take a free card one higher or lower than the one in the sun; kings and aces meet. The first card of a run is worth 1, the next 2, and so on; turning an hour ends the run. The summits are worth 10, 15 and 25 in the order they're reached. Taking everything adds 5 for each hour left. Days are 24, 20 or 17 hours long.

**Always possible.** `makeDeal` shuffles until `solve`, a search with memory, finds a way to clear the day in the light there is. It takes about 20 ms in summer and 50 ms in winter.

**Requests.** Moves are made on the phone at once and sent in a bunch when an hour is turned, when the day is over, or after five seconds without a move. A day is about 25 requests at most. Each bunch says how many moves came before it, so a resend is never counted twice.

**Secrets.** A phone knows the next two hours, so turning one never waits; the server keeps the rest. Everyone else sees which slabs are gone, the hour and the points.

**Bots.** Easy ones take any card that fits. The others look for the longest run from where they are, the hard ones further.
