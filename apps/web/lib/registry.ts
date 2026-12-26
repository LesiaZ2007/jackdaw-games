import type { GameRegistry } from '@jackdaw/engine';
import { avalon } from '@jackdaw/game-avalon';
import { backgammon } from '@jackdaw/game-backgammon';
import { chess } from '@jackdaw/game-chess';
import { go } from '@jackdaw/game-go';
import { tetra } from '@jackdaw/game-tetra';
import { billiards } from '@jackdaw/game-billiards';
import { renju } from '@jackdaw/game-renju';
import { mancala } from '@jackdaw/game-mancala';
import { snakes } from '@jackdaw/game-snakes';
import { stars } from '@jackdaw/game-stars';
import { sudoku } from '@jackdaw/game-sudoku';
import { dominoes } from '@jackdaw/game-dominoes';
import { trapcat } from '@jackdaw/game-trapcat';
import { pairs } from '@jackdaw/game-pairs';
import { yacht } from '@jackdaw/game-yacht';
import { blackjack } from '@jackdaw/game-blackjack';
import { ultimate } from '@jackdaw/game-ultimate';
import { reversi } from '@jackdaw/game-reversi';
import { fourrow } from '@jackdaw/game-fourrow';
import { battleship } from '@jackdaw/game-battleship';
import { monopoly } from '@jackdaw/game-monopoly';
import { catan } from '@jackdaw/game-catan';
import { mafia } from '@jackdaw/game-mafia';
import { codenames } from '@jackdaw/game-codenames';
import { kings } from '@jackdaw/game-kings';
import { crossword } from '@jackdaw/game-crossword';
import { uno } from '@jackdaw/game-uno';
import { poker } from '@jackdaw/game-poker';
import { risk } from '@jackdaw/game-risk';
import { durak } from '@jackdaw/game-durak';
import { eights } from '@jackdaw/game-eights';
import { bridge } from '@jackdaw/game-bridge';
import { buzzard } from '@jackdaw/game-buzzard';
import { hearts } from '@jackdaw/game-hearts';
import { rps } from '@jackdaw/game-rps';
import { secretHitler } from '@jackdaw/game-secret-hitler';
import { wavelength } from '@jackdaw/game-wavelength';
import { wordhoard } from '@jackdaw/game-wordhoard';
import { zap } from '@jackdaw/game-zap';
import { fandango } from '@jackdaw/game-fandango';
import { fictionary } from '@jackdaw/game-fictionary';
import { slapstick } from '@jackdaw/game-slapstick';
import { solitaire } from '@jackdaw/game-solitaire';
import { cambio } from '@jackdaw/game-cambio';
import { maze } from '@jackdaw/game-maze';
import { inkling } from '@jackdaw/game-inkling';
import { fours } from '@jackdaw/game-fours';
import { scarecrow } from '@jackdaw/game-scarecrow';
import { soundings } from '@jackdaw/game-soundings';
import { whereabouts } from '@jackdaw/game-whereabouts';
import { keystone } from '@jackdaw/game-keystone';
import { peaks } from '@jackdaw/game-peaks';
import { fish } from '@jackdaw/game-fish';
import { gofish } from '@jackdaw/game-gofish';
import { pyramid } from '@jackdaw/game-pyramid';
import { landlord } from '@jackdaw/game-landlord';
import { blocks4 } from '@jackdaw/game-blocks4';
import { mahjong } from '@jackdaw/game-mahjong';
import { minigolf } from '@jackdaw/game-minigolf';
import { balance } from '@jackdaw/game-balance';
import { spoons } from '@jackdaw/game-spoons';
import { war } from '@jackdaw/game-war';
import { roulette } from '@jackdaw/game-roulette';
import { slots } from '@jackdaw/game-slots';
import { craps } from '@jackdaw/game-craps';
import { baccarat } from '@jackdaw/game-baccarat';

/**
 * The one place games are registered. The room runtime runs these modules, and the catalog
 * lists their metadata. Adding a game = add its module here (screens are registered separately
 * on the client, so the server never imports React).
 */
export const games: GameRegistry = {
  [avalon.meta.id]: avalon,
  [backgammon.meta.id]: backgammon,
  [chess.meta.id]: chess,
  [go.meta.id]: go,
  [tetra.meta.id]: tetra,
  [billiards.meta.id]: billiards,
  [renju.meta.id]: renju,
  [reversi.meta.id]: reversi,
  [mancala.meta.id]: mancala,
  [snakes.meta.id]: snakes,
  [stars.meta.id]: stars,
  [ultimate.meta.id]: ultimate,
  [yacht.meta.id]: yacht,
  [blackjack.meta.id]: blackjack,
  [dominoes.meta.id]: dominoes,
  [trapcat.meta.id]: trapcat,
  [pairs.meta.id]: pairs,
  [sudoku.meta.id]: sudoku,
  [fourrow.meta.id]: fourrow,
  [battleship.meta.id]: battleship,
  [monopoly.meta.id]: monopoly,
  [catan.meta.id]: catan,
  [codenames.meta.id]: codenames,
  [kings.meta.id]: kings,
  [mafia.meta.id]: mafia,
  [crossword.meta.id]: crossword,
  [uno.meta.id]: uno,
  [poker.meta.id]: poker,
  [risk.meta.id]: risk,
  [durak.meta.id]: durak,
  [eights.meta.id]: eights,
  [bridge.meta.id]: bridge,
  [buzzard.meta.id]: buzzard,
  [hearts.meta.id]: hearts,
  [rps.meta.id]: rps,
  [secretHitler.meta.id]: secretHitler,
  [wavelength.meta.id]: wavelength,
  [wordhoard.meta.id]: wordhoard,
  [zap.meta.id]: zap,
  [fandango.meta.id]: fandango,
  [fictionary.meta.id]: fictionary,
  [slapstick.meta.id]: slapstick,
  [solitaire.meta.id]: solitaire,
  [cambio.meta.id]: cambio,
  [maze.meta.id]: maze,
  [inkling.meta.id]: inkling,
  [fours.meta.id]: fours,
  [scarecrow.meta.id]: scarecrow,
  [soundings.meta.id]: soundings,
  [whereabouts.meta.id]: whereabouts,
  [keystone.meta.id]: keystone,
  [peaks.meta.id]: peaks,
  [fish.meta.id]: fish,
  [gofish.meta.id]: gofish,
  [pyramid.meta.id]: pyramid,
  [landlord.meta.id]: landlord,
  [blocks4.meta.id]: blocks4,
  [mahjong.meta.id]: mahjong,
  [minigolf.meta.id]: minigolf,
  [balance.meta.id]: balance,
  [spoons.meta.id]: spoons,
  [war.meta.id]: war,
  [roulette.meta.id]: roulette,
  [slots.meta.id]: slots,
  [craps.meta.id]: craps,
  [baccarat.meta.id]: baccarat,
};
