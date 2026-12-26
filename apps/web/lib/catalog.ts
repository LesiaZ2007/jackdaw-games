import type { GameMeta } from '@jackdaw/engine';
import { avalonUi } from '@jackdaw/game-avalon/ui';
import { backgammonUi } from '@jackdaw/game-backgammon/ui';
import { chessUi } from '@jackdaw/game-chess/ui';
import { goUi } from '@jackdaw/game-go/ui';
import { tetraUi } from '@jackdaw/game-tetra/ui';
import { billiardsUi } from '@jackdaw/game-billiards/ui';
import { renjuUi } from '@jackdaw/game-renju/ui';
import { mancalaUi } from '@jackdaw/game-mancala/ui';
import { snakesUi } from '@jackdaw/game-snakes/ui';
import { starsUi } from '@jackdaw/game-stars/ui';
import { sudokuUi } from '@jackdaw/game-sudoku/ui';
import { dominoesUi } from '@jackdaw/game-dominoes/ui';
import { trapcatUi } from '@jackdaw/game-trapcat/ui';
import { pairsUi } from '@jackdaw/game-pairs/ui';
import { yachtUi } from '@jackdaw/game-yacht/ui';
import { blackjackUi } from '@jackdaw/game-blackjack/ui';
import { ultimateUi } from '@jackdaw/game-ultimate/ui';
import { reversiUi } from '@jackdaw/game-reversi/ui';
import { fourrowUi } from '@jackdaw/game-fourrow/ui';
import { battleshipUi } from '@jackdaw/game-battleship/ui';
import { monopolyUi } from '@jackdaw/game-monopoly/ui';
import { catanUi } from '@jackdaw/game-catan/ui';
import { codenamesUi } from '@jackdaw/game-codenames/ui';
import { kingsUi } from '@jackdaw/game-kings/ui';
import { mafiaUi } from '@jackdaw/game-mafia/ui';
import { cambioUi } from '@jackdaw/game-cambio/ui';
import { crosswordUi } from '@jackdaw/game-crossword/ui';
import { unoUi } from '@jackdaw/game-uno/ui';
import { pokerUi } from '@jackdaw/game-poker/ui';
import { riskUi } from '@jackdaw/game-risk/ui';
import { durakUi } from '@jackdaw/game-durak/ui';
import { eightsUi } from '@jackdaw/game-eights/ui';
import { bridgeUi } from '@jackdaw/game-bridge/ui';
import { buzzardUi } from '@jackdaw/game-buzzard/ui';
import { heartsUi } from '@jackdaw/game-hearts/ui';
import { rpsUi } from '@jackdaw/game-rps/ui';
import { secretHitlerUi } from '@jackdaw/game-secret-hitler/ui';
import { wavelengthUi } from '@jackdaw/game-wavelength/ui';
import { wordhoardUi } from '@jackdaw/game-wordhoard/ui';
import { zapUi } from '@jackdaw/game-zap/ui';
import { fandangoUi } from '@jackdaw/game-fandango/ui';
import { fictionaryUi } from '@jackdaw/game-fictionary/ui';
import { slapstickUi } from '@jackdaw/game-slapstick/ui';
import { solitaireUi } from '@jackdaw/game-solitaire/ui';
import { mazeUi } from '@jackdaw/game-maze/ui';
import { inklingUi } from '@jackdaw/game-inkling/ui';
import { foursUi } from '@jackdaw/game-fours/ui';
import { scarecrowUi } from '@jackdaw/game-scarecrow/ui';
import { soundingsUi } from '@jackdaw/game-soundings/ui';
import { whereaboutsUi } from '@jackdaw/game-whereabouts/ui';
import { keystoneUi } from '@jackdaw/game-keystone/ui';
import { peaksUi } from '@jackdaw/game-peaks/ui';
import { fishUi } from '@jackdaw/game-fish/ui';
import { gofishUi } from '@jackdaw/game-gofish/ui';
import { pyramidUi } from '@jackdaw/game-pyramid/ui';
import { landlordUi } from '@jackdaw/game-landlord/ui';
import { blocks4Ui } from '@jackdaw/game-blocks4/ui';
import { mahjongUi } from '@jackdaw/game-mahjong/ui';
import { minigolfUi } from '@jackdaw/game-minigolf/ui';
import { balanceUi } from '@jackdaw/game-balance/ui';
import { spoonsUi } from '@jackdaw/game-spoons/ui';
import { warUi } from '@jackdaw/game-war/ui';
import { rouletteUi } from '@jackdaw/game-roulette/ui';
import { slotsUi } from '@jackdaw/game-slots/ui';
import { crapsUi } from '@jackdaw/game-craps/ui';
import { baccaratUi } from '@jackdaw/game-baccarat/ui';
import type { GameAbout, GameArt, GameUi } from '@jackdaw/ui';
import { boxArt, kindOrder } from './games-lite';
import { games } from './registry';
import { upcoming } from './upcoming';

/**
 * Everything the catalog and lobby know about each game. Playable games come from the
 * registry (rules) plus their UI module (art, about, screens). Games still being built are
 * listed too, grayed as "Coming soon", so friends can see what's next.
 *
 * This module carries every game's rules and screens. The home page uses lib/games-lite.ts
 * instead, which has only what a box cover needs.
 */
export interface CatalogEntry {
  meta: GameMeta;
  art: GameArt;
  about: GameAbout;
  playable: boolean;
  /** Present only for playable games. */
  ui?: GameUi;
}

/** Client UI modules for registered games, by id. Add a game's `./ui` export here. */
export const gameUis: Record<string, GameUi> = {
  avalon: avalonUi,
  backgammon: backgammonUi,
  chess: chessUi,
  go: goUi,
  tetra: tetraUi,
  billiards: billiardsUi,
  renju: renjuUi,
  reversi: reversiUi,
  mancala: mancalaUi,
  snakes: snakesUi,
  stars: starsUi,
  ultimate: ultimateUi,
  yacht: yachtUi,
  blackjack: blackjackUi,
  dominoes: dominoesUi,
  trapcat: trapcatUi,
  pairs: pairsUi,
  sudoku: sudokuUi,
  fourrow: fourrowUi,
  battleship: battleshipUi,
  monopoly: monopolyUi,
  catan: catanUi,
  codenames: codenamesUi,
  kings: kingsUi,
  mafia: mafiaUi,
  cambio: cambioUi,
  crossword: crosswordUi,
  uno: unoUi,
  poker: pokerUi,
  risk: riskUi,
  durak: durakUi,
  eights: eightsUi,
  bridge: bridgeUi,
  buzzard: buzzardUi,
  hearts: heartsUi,
  rps: rpsUi,
  'secret-hitler': secretHitlerUi,
  wavelength: wavelengthUi,
  wordhoard: wordhoardUi,
  zap: zapUi,
  fandango: fandangoUi,
  fictionary: fictionaryUi,
  slapstick: slapstickUi,
  solitaire: solitaireUi,
  maze: mazeUi,
  inkling: inklingUi,
  fours: foursUi,
  scarecrow: scarecrowUi,
  soundings: soundingsUi,
  whereabouts: whereaboutsUi,
  keystone: keystoneUi,
  peaks: peaksUi,
  fish: fishUi,
  gofish: gofishUi,
  pyramid: pyramidUi,
  landlord: landlordUi,
  blocks4: blocks4Ui,
  mahjong: mahjongUi,
  minigolf: minigolfUi,
  balance: balanceUi,
  spoons: spoonsUi,
  war: warUi,
  roulette: rouletteUi,
  slots: slotsUi,
  craps: crapsUi,
  baccarat: baccaratUi,
};

export { CATEGORY_LABEL, COMPLEXITY_LABEL, KINDS, unfitReason, type Kind } from './games-lite';

/** Every game, playable ones first, each group by kind and then by name. */
export const catalog: CatalogEntry[] = [
  ...Object.values(games).flatMap((g) => {
    const ui = gameUis[g.meta.id];
    const art = ui && boxArt(ui.art, g.meta);
    return ui ? [{ meta: g.meta, art: art!, about: ui.about, playable: true, ui }] : [];
  }),
  ...upcoming
    .filter((u) => !games[u.meta.id])
    .map((u) => ({ ...u, art: boxArt(u.art, u.meta), playable: false })),
].sort(
  (a, b) =>
    Number(b.playable) - Number(a.playable) ||
    kindOrder(a.meta.category) - kindOrder(b.meta.category) ||
    a.meta.name.localeCompare(b.meta.name),
);

export function catalogEntry(id: string | null | undefined): CatalogEntry | undefined {
  return catalog.find((e) => e.meta.id === id);
}
