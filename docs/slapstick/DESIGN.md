# Slapstick: design

A party game that plays like Quiplash: two people finish the same silly prompt, everyone else votes
for the funnier line, and the loser falls flat. Every prompt and house line is written for this
game; none come from Quiplash.

## A game

- 3 to 12 players. Length is Short (1 round and the final), Standard (2) or Long (3).
- **Write.** Each round has as many prompts as players, dealt around a shuffled ring so everyone
  writes for two, each shared with one other person. A line is up to 60 characters and can be
  changed until writing closes. When the clock runs out, whatever is typed goes up as it is.
- **Hand me a line.** The house offers two of the prompt's own lines, once per prompt, and never the
  same two to both players. Changed, it's yours; used as it came, it earns half.
- **Vote.** Matchups come up one at a time, in another order than the ring's: two signs, no names.
  Everyone but the two who had the prompt taps the funnier one, and can switch until the votes close.
- **The fall.** Voters' crests land on the signs one by one, then the names and points appear, the
  winner hops and the loser keels over.
- **The final.** Everyone answers one prompt and gives out up to three votes.
- **Points.** A matchup is worth 1000 times the round, split by its votes, plus 250 times the round
  for taking every one of two or more votes. The final's pool is 500 per player times the rounds
  plus one. If only one of the two wrote, they take the matchup. If both wrote the same line, that's
  a jinx and nobody scores.
- **Clock.** Relaxed (120 s to write, 30 to vote), Quick (70 / 18) or Off. Anyone who's done can
  give the rest 20 seconds. Reveals move on by themselves, or with Next.

## The prompts

`src/bank/`: general prompts, prompts about someone at the table (`@` becomes a player who isn't
answering that one) and finals, each with its house lines. Mixed deals about one in four about the
table. Teasing, never mean. Only the rules import the bank, so it never reaches a browser.

## Secrets

Who wrote a line is secret until its reveal. During a vote the table view has only the two texts and
how many votes are in, and `waitingOn` names nobody, because the two people it left out would be the
authors. Prompts and lines still to come are only in their own writers' views.

## Requests

Plain polling, nothing live: one request per line, help, vote, nudge or next. Drafts stay on the
device. Votes landing, the fall and the moment are timed from `shownAt` on every screen, without
polling for them.

## Bots

A bot can't be funny, so it borrows: it asks the house, hands in one of the lines (for half points),
and votes for anything that isn't its own. There's no skill to set, so there are no levels.

## Look: the pop-up book

A pop-up book at sunset, cut out of flat paper: a peach sky, hills in strips with a cream cut edge
and one flat shade, and a stage that folds down toward you. Animals in their Sunday best stand
behind the signs, cut from J. J. Grandville's engravings for _Scènes de la vie privée et publique
des animaux_ (1842, public domain) and printed in one ink each. The pair on stage goes by the
matchup's number alone, so it never hints at the authors. Dark is the same book in the evening.

- The set is real CSS 3D: the floor is folded back and each piece stands up on it. Anything outside
  its own box, or below the stage's plane, is cut off.
- Everything is sized in `--u`, worked out from the book's container, so one layout fits a phone, a
  laptop and the TV. Keep it the same in every phase; only the writing gets its own, to fit above a
  phone's keyboard.
- The lobby is the book's title page: an animal pops up with a sign for everyone who sits down.
- Colors at the top of `slapstick.css`, prefix `slp`. Sounds are made on the device (`sound.ts`).
