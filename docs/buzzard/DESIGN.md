# Buzzard

A quiz board for 2 to 12 players, played like _Jeopardy!_ with its own name, rules wording and clues.

## The look

A collector's drawer. Oxblood paper lines it, each egg lies in its own hollow, and the labels are cream card set in Rozha One. The eggs are cut from Henry Seebohm's _Coloured Figures of the Eggs of British Birds_ (1896, public domain). Columns are categories and the bigger birds' eggs are worth more. A taken egg leaves an empty hollow. On a phone the board turns: one row to a category, so all of it fits without scrolling.

The egg someone picks is lifted out beside its clue, and on a phone that egg is the buzzer. When nobody gets a clue the egg breaks in two.

## A clue

1. **Pick.** Whoever was right last chooses (20 seconds, then the drawer chooses).
2. **Read.** Buzzers stay shut for 3 to 6.5 seconds, longer for longer clues.
3. **Buzz.** 6, 10 or 15 seconds, by the thinking-time option.
4. **Answer.** Typed. A wrong answer costs the clue's points (an option), and the buzzers open again for the others.
5. **Reveal.** Anyone but the answerer can count an answer that was refused.

One egg on the first board, and two on the second, are a cuckoo's: whoever finds it stakes points and answers alone. When the drawer is empty everyone stakes on one last clue, seeing only its category.

## Fair buzzing over polling

Phones hear about things up to a second apart. Every buzzer opens at the same server time, `openAt`, and a buzz carries its own time since then. After the first buzz the server waits 900 ms and gives the clue to the quickest. A reported time is never later than its arrival, nor sooner than a thumb could be. The others stay in line for the next go.

## Answers

`answer.ts` drops articles, "what is", accents and punctuation, reads number words, and allows a small slip in longer words. It compares against the clue's answer and its alternates.

## Clues

`bank.ts` holds 236 clues, five to a category from easy to hard, and the last clues. Each was written for this game and checked against its Wikipedia page. The bank stays on the server: the table sees a clue's words once its egg is lifted, and its answer only at the reveal. A test checks every view for answers and hidden cuckoos.

## Bots

A bot looks up the clue it can see, as general knowledge. A fixed roll for that bot, clue and level decides whether it knows the answer, less often for bigger eggs. It plans its buzz while everyone reads, so it is subject to the same race.

## Ending

The most points wins. Ending early can save the clues played so far. The recap lists each clue with who said what, and the story shows the race, the quickest buzz and the clues that beat everyone.
