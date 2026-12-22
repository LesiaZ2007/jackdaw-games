# Whereabouts

A place comes up and everyone points to it on a map of the world. Closest scores most.

**Look.** An airline's route map in two inks: a vermilion sea, bare paper for land, and everything else black. The map goes on round for ever, so there is never an edge of the world to look at and no place is ever in a corner. The name is set as large as the panel allows. A pin is drawn as its latitude and longitude, two lines right across the map. When everyone is in, a route is flown from every pin to the place itself along the great circle, so the lines curve the way they do in the back of an in-flight magazine, and run off one side of the world onto the other when that is the short way round. At night the sea goes dark and the land glows. The clock is a black tab hanging off the panel.

**Map.** Natural Earth 1:50m land and lakes and 1:110m boundaries (public domain), simplified and drawn in Miller's projection, 80 KB before compression, fetched once. `geo.ts` holds the projection, so pins and coast always agree.

**Places.** 191 capitals, 153 other cities and 92 landmarks. Cities and capitals come from Natural Earth's populated places (public domain), landmark positions from Wikidata (CC0). Places whose country is in dispute are left out. Cities say which country they're in; landmarks don't, since that's half the question. No two places in a row are within 1,500 km, so the last pin never helps.

**Rules.** Three to fifteen places, 20, 40 or 90 seconds each. A pin within 25 km is worth 1,000 points; beyond that the points fall away by about two thirds for every 1,800 km. If the time runs out, the pin goes in where it is. The answer stays up for twelve seconds or until everyone presses Next.

**Requests.** One for the pin and one for Next. Moving the pin and the map stays on the phone.

**Secrets.** The place's position and everyone's pins stay on the server until all are in, and places to come are never sent.

**Bots.** They aim at the right place and miss by a bell curve, wider for the easy ones, who now and then have no idea at all.
