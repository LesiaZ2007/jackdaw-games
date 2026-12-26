import type { GameCategory, GameMeta } from '@jackdaw/engine';
import { meta as avalon } from '@jackdaw/game-avalon/meta';
import { meta as backgammon } from '@jackdaw/game-backgammon/meta';
import { meta as chess } from '@jackdaw/game-chess/meta';
import { meta as go } from '@jackdaw/game-go/meta';
import { meta as tetra } from '@jackdaw/game-tetra/meta';
import { meta as billiards } from '@jackdaw/game-billiards/meta';
import { meta as renju } from '@jackdaw/game-renju/meta';
import { meta as mancala } from '@jackdaw/game-mancala/meta';
import { meta as snakes } from '@jackdaw/game-snakes/meta';
import { meta as stars } from '@jackdaw/game-stars/meta';
import { meta as sudoku } from '@jackdaw/game-sudoku/meta';
import { meta as dominoes } from '@jackdaw/game-dominoes/meta';
import { meta as trapcat } from '@jackdaw/game-trapcat/meta';
import { meta as pairs } from '@jackdaw/game-pairs/meta';
import { meta as yacht } from '@jackdaw/game-yacht/meta';
import { meta as blackjack } from '@jackdaw/game-blackjack/meta';
import { meta as ultimate } from '@jackdaw/game-ultimate/meta';
import { meta as reversi } from '@jackdaw/game-reversi/meta';
import { meta as fourrow } from '@jackdaw/game-fourrow/meta';
import { meta as battleship } from '@jackdaw/game-battleship/meta';
import { meta as cambio } from '@jackdaw/game-cambio/meta';
import { meta as catan } from '@jackdaw/game-catan/meta';
import { meta as codenames } from '@jackdaw/game-codenames/meta';
import { meta as crossword } from '@jackdaw/game-crossword/meta';
import { meta as fandango } from '@jackdaw/game-fandango/meta';
import { meta as fictionary } from '@jackdaw/game-fictionary/meta';
import { meta as slapstick } from '@jackdaw/game-slapstick/meta';
import { meta as kings } from '@jackdaw/game-kings/meta';
import { meta as mafia } from '@jackdaw/game-mafia/meta';
import { meta as maze } from '@jackdaw/game-maze/meta';
import { meta as monopoly } from '@jackdaw/game-monopoly/meta';
import { meta as poker } from '@jackdaw/game-poker/meta';
import { meta as risk } from '@jackdaw/game-risk/meta';
import { meta as durak } from '@jackdaw/game-durak/meta';
import { meta as eights } from '@jackdaw/game-eights/meta';
import { meta as bridge } from '@jackdaw/game-bridge/meta';
import { meta as buzzard } from '@jackdaw/game-buzzard/meta';
import { meta as hearts } from '@jackdaw/game-hearts/meta';
import { meta as rps } from '@jackdaw/game-rps/meta';
import { meta as secretHitler } from '@jackdaw/game-secret-hitler/meta';
import { meta as solitaire } from '@jackdaw/game-solitaire/meta';
import { meta as uno } from '@jackdaw/game-uno/meta';
import { meta as wavelength } from '@jackdaw/game-wavelength/meta';
import { meta as wordhoard } from '@jackdaw/game-wordhoard/meta';
import { meta as zap } from '@jackdaw/game-zap/meta';
import { meta as inkling } from '@jackdaw/game-inkling/meta';
import { meta as fours } from '@jackdaw/game-fours/meta';
import { meta as scarecrow } from '@jackdaw/game-scarecrow/meta';
import { meta as soundings } from '@jackdaw/game-soundings/meta';
import { meta as whereabouts } from '@jackdaw/game-whereabouts/meta';
import { meta as keystone } from '@jackdaw/game-keystone/meta';
import { meta as peaks } from '@jackdaw/game-peaks/meta';
import { meta as fish } from '@jackdaw/game-fish/meta';
import { meta as gofish } from '@jackdaw/game-gofish/meta';
import { meta as pyramid } from '@jackdaw/game-pyramid/meta';
import { meta as landlord } from '@jackdaw/game-landlord/meta';
import { meta as blocks4 } from '@jackdaw/game-blocks4/meta';
import { meta as mahjong } from '@jackdaw/game-mahjong/meta';
import { meta as minigolf } from '@jackdaw/game-minigolf/meta';
import { meta as balance } from '@jackdaw/game-balance/meta';
import { meta as spoons } from '@jackdaw/game-spoons/meta';
import { meta as war } from '@jackdaw/game-war/meta';
import { meta as roulette } from '@jackdaw/game-roulette/meta';
import { meta as slots } from '@jackdaw/game-slots/meta';
import { meta as craps } from '@jackdaw/game-craps/meta';
import { meta as baccarat } from '@jackdaw/game-baccarat/meta';
import type { Field, GameArt, Heraldic } from '@jackdaw/ui';

/**
 * The games as the home page needs them: name, sizes and box art, and nothing else. It imports
 * each game's `meta` only (a few lines of data), never its rules, bot or screens, so the first
 * page a visitor loads doesn't carry every game. The full catalog (lib/catalog.ts), with each
 * game's screens and write-up, is for the lobby and the game pages. A test keeps the two in step.
 */

export interface Kind {
  kind: GameCategory;
  /** Short label for a cover's tag and the filters, e.g. "Board". */
  label: string;
  /** The heading over a group of them, e.g. "Board games". */
  title: string;
  line: string;
  /** The tincture this kind is printed in, wherever a game's box shows. */
  tint: Heraldic;
  /** The glyph on its shield. */
  glyph: string;
}

/**
 * The kinds of game. A Record, so a new kind won't typecheck until it has an entry (and can't
 * drop off the home page).
 */
const KIND_INFO: Record<GameCategory, Omit<Kind, 'kind'>> = {
  'social-deduction': {
    label: 'Hidden roles',
    title: 'Hidden roles',
    line: 'Lie, accuse, survive.',
    tint: 'gules',
    glyph: 'avalon',
  },
  board: {
    label: 'Board',
    title: 'Board games',
    line: 'Long evenings and big maps.',
    tint: 'vert',
    glyph: 'hexes',
  },
  card: {
    label: 'Card',
    title: 'Card games',
    line: 'Shuffle up and deal.',
    tint: 'azure',
    glyph: 'cards',
  },
  word: {
    label: 'Word and party',
    title: 'Word and party',
    line: 'Clues, guesses and shouting.',
    tint: 'purpure',
    glyph: 'tiles',
  },
  mini: {
    label: 'Mini game',
    title: 'Mini games',
    line: 'A quick round between the big ones.',
    tint: 'tenne',
    glyph: 'bolt',
  },
};

/**
 * The kinds in the one order every list uses: the home shelves, the catalog, the lobby's picker
 * and the filters.
 */
export const KINDS: Kind[] = (
  ['social-deduction', 'board', 'card', 'word', 'mini'] satisfies GameCategory[]
).map((kind) => ({ kind, ...KIND_INFO[kind] }));

export const kindOrder = (category: GameCategory) => KINDS.findIndex((k) => k.kind === category);

/**
 * A game's box is printed in its kind's color wherever it shows (2026-10-31: "each category has
 * its own color"), so a game never changes color between the home page, the catalog, the lobby
 * and the TV. Its field pattern and emblem stay its own.
 */
export const boxArt = (art: Pick<GameArt, 'field' | 'glyph'>, meta: GameMeta): GameArt => ({
  ...art,
  band: KIND_INFO[meta.category].tint,
  cover: meta.id in CAPTIONS ? `/covers/${meta.id}` : undefined,
});

/**
 * The line under a game's cover: what it plays like, for the names people know it by, or what
 * you do in it. The part in the second place is set bold. Every game with a printed cover
 * (`public/covers/<id>.webp`) has one.
 *
 * Every cover carries the game's title. When that isn't the name most people know the game by,
 * this line must say it ("Plays like Yahtzee").
 */
export const CAPTIONS: Record<string, [lead: string, strong: string]> = {
  avalon: ['', 'Find the traitors'],
  backgammon: ['', 'Race home first'],
  balance: ['Plays like', 'Apples to Apples'],
  battleship: ['Plays like', 'Battleship'],
  cambio: ['Also known as', 'Cabo'],
  catan: ['', 'Settle, trade, build'],
  codenames: ['Plays like', 'Codenames'],
  crossword: ['', 'Solve together or race'],
  durak: ['', 'Don’t be the fool'],
  eights: ['', 'Call the suit'],
  fandango: ['Plays like', 'LinkedIn’s Tango'],
  fictionary: ['Plays like', 'Fibbage'],
  slapstick: ['Plays like', 'Quiplash'],
  fours: ['Plays like', 'Connections'],
  fish: ['Also known as', 'Literature'],
  gofish: ['', 'Ask or go fish'],
  bridge: ['', 'Bid and make it'],
  buzzard: ['Plays like', 'Jeopardy!'],
  hearts: ['', 'Shoot the moon'],
  chess: ['', 'Checkmate'],
  go: ['', 'Surround and capture'],
  tetra: ['Plays like', 'Tetris'],
  billiards: ['', 'Also known as pool'],
  renju: ['Plays like', 'Gomoku'],
  reversi: ['Plays like', 'Othello'],
  mancala: ['', 'Sow, land, capture'],
  snakes: ['', 'Climb high, mind the fall'],
  stars: ['', 'Hop across the star'],
  ultimate: ['', 'Nine boards in one'],
  yacht: ['Plays like', 'Yahtzee'],
  blackjack: ['Also known as', '21'],
  blocks4: ['Plays like', 'Blokus'],
  dominoes: ['', 'Match the ends'],
  trapcat: ['', 'Close every escape'],
  pairs: ['Plays like', 'Memory'],
  sudoku: ['', 'Race over the bridge'],
  fourrow: ['Plays like', 'Connect Four'],
  inkling: ['Plays like', 'Wordle'],
  kings: ['Plays like', 'LinkedIn’s Queens'],
  landlord: ['Plays like', 'Dou Dizhu'],
  mafia: ['Includes', 'Werewolf'],
  mahjong: ['', 'Four sets and a pair'],
  maze: ['Plays like', 'Pac-Man'],
  minigolf: ['', 'Putt across the carpets'],
  monopoly: ['', 'Buy up the town'],
  peaks: ['', 'Clear all three peaks'],
  poker: ['', 'Texas Hold’em'],
  pyramid: ['', 'Pair to thirteen'],
  risk: ['', 'Take over the world'],
  roulette: ['', 'Ride Fortune’s wheel'],
  slots: ['', 'Reels in an elephant clock'],
  craps: ['', 'Everyone bets, one throws'],
  baccarat: ['', 'Which hand is nearer nine?'],
  rps: ['', 'Everyone at once'],
  'secret-hitler': ['', 'Pass laws, trust no one'],
  scarecrow: ['', 'Guess it letter by letter'],
  solitaire: ['', 'Race to clear out'],
  soundings: ['', 'Mind the mines'],
  spoons: ['', 'Match four, grab a spoon'],
  uno: ['', 'Match it and shout'],
  war: ['', 'Turn cards, win the field'],
  whereabouts: ['Plays like', 'MapTap'],
  keystone: ['Plays like', 'Spelling Bee'],
  wavelength: ['', 'One clue, one dial'],
  wordhoard: ['Plays like', 'Scrabble'],
  zap: ['Plays like', 'LinkedIn’s Zip'],
};

/**
 * The index lists games by name, so a caption that only repeats the name gets one of these.
 * Keep them as short as a caption: a line that wraps makes its whole row taller.
 */
export const INDEX_LINES: Record<string, string> = {
  battleship: 'Find the fleet, sink it',
  codenames: 'One clue, many words',
  wordhoard: 'Build words, rack up points',
};

/** "Plays like Othello", for games whose usual name is another one; nothing for the rest. */
export function playsLike(id: string): string | undefined {
  const [lead, strong] = CAPTIONS[id] ?? ['', ''];
  return lead === 'Plays like' ? `${lead} ${strong}` : undefined;
}

/** Short kind labels, in the shared order. */
export const CATEGORY_LABEL = Object.fromEntries(KINDS.map((k) => [k.kind, k.label])) as Record<
  GameCategory,
  string
>;

export const COMPLEXITY_LABEL: Record<1 | 2 | 3, string> = { 1: 'Light', 2: 'Medium', 3: 'Heavy' };

/** Why a game can't be played with this many players, or null if it can. */
export function unfitReason(meta: GameMeta, players: number): string | null {
  if (players >= meta.minPlayers && players <= meta.maxPlayers) return null;
  return meta.minPlayers === meta.maxPlayers
    ? `Needs exactly ${meta.minPlayers} players`
    : `Needs ${meta.minPlayers} to ${meta.maxPlayers} players`;
}

/** A game's box: enough to print its cover. */
export interface BoxEntry {
  meta: GameMeta;
  art: GameArt;
}

/** Each playable game's field and emblem (the same pair its screens module declares as `art`). */
const BOXES: [GameMeta, Field, string][] = [
  [avalon, 'wavy', 'avalon'],
  [backgammon, 'paly', 'tables'],
  [chess, 'checky', 'aviary'],
  [go, 'fretty', 'stones'],
  [tetra, 'checky', 'lancet'],
  [renju, 'semee', 'pearls'],
  [billiards, 'fretty', 'cue'],
  [reversi, 'semee', 'eclipse'],
  [mancala, 'semee', 'pits'],
  [snakes, 'checky', 'ladder'],
  [stars, 'lozengy', 'star'],
  [ultimate, 'fretty', 'nine'],
  [yacht, 'wavy', 'cutter'],
  [blackjack, 'lozengy', 'twentyone'],
  [dominoes, 'lozengy', 'domino'],
  [trapcat, 'semee', 'tabby'],
  [pairs, 'fretty', 'twins'],
  [sudoku, 'lozengy', 'digits'],
  [fourrow, 'paly', 'rack'],
  [battleship, 'fretty', 'ship'],
  [cambio, 'wavy', 'peek'],
  [catan, 'semee', 'hexes'],
  [codenames, 'checky', 'grid'],
  [crossword, 'checky', 'crossword'],
  [fandango, 'semee', 'sunmoon'],
  [fictionary, 'lozengy', 'quill'],
  [slapstick, 'bendy', 'popup'],
  [kings, 'checky', 'crown'],
  [mafia, 'fretty', 'fedora'],
  [maze, 'checky', 'chomper'],
  [monopoly, 'fretty', 'house'],
  [poker, 'lozengy', 'cards'],
  [risk, 'checky', 'banners'],
  [durak, 'fretty', 'durak'],
  [eights, 'bendy', 'eights'],
  [bridge, 'wavy', 'bridge'],
  [buzzard, 'semee', 'egg'],
  [hearts, 'semee', 'hearts'],
  [rps, 'paly', 'rps'],
  [secretHitler, 'lozengy', 'ballot'],
  [solitaire, 'bendy', 'patience'],
  [uno, 'checky', 'uno'],
  [wavelength, 'bendy', 'dial'],
  [wordhoard, 'semee', 'tiles'],
  [zap, 'bendy', 'bolt'],
  [inkling, 'semee', 'letter'],
  [fours, 'checky', 'drawers'],
  [scarecrow, 'semee', 'crow'],
  [soundings, 'semee', 'sounding'],
  [whereabouts, 'semee', 'route'],
  [peaks, 'semee', 'summit'],
  [keystone, 'semee', 'arch'],
  [fish, 'wavy', 'octopus'],
  [gofish, 'wavy', 'gyotaku'],
  [pyramid, 'lozengy', 'pyramid'],
  [landlord, 'wavy', 'handscroll'],
  [blocks4, 'checky', 'cornerstones'],
  [mahjong, 'fretty', 'mjtile'],
  [minigolf, 'lozengy', 'chahar'],
  [balance, 'semee', 'scales'],
  [spoons, 'paly', 'lovespoon'],
  [war, 'checky', 'byobu'],
  [roulette, 'lozengy', 'fortune'],
  [slots, 'semee', 'howdah'],
  [craps, 'lozengy', 'bonedice'],
  [baccarat, 'semee', 'stag'],
];

/** Every playable game's box, by kind and then by name: the order of the full catalog. */
export const boxes: BoxEntry[] = BOXES.map(([meta, field, glyph]) => ({
  meta,
  art: boxArt({ field, glyph }, meta),
})).sort(
  (a, b) =>
    kindOrder(a.meta.category) - kindOrder(b.meta.category) ||
    a.meta.name.localeCompare(b.meta.name),
);

/**
 * The home page's shelves. A shelf is a reason to pick a game, not its category, so a game can
 * stand on more than one, and every shelf has at least a full row on a wide screen. A test
 * checks that every game is on one.
 */
export interface Shelf {
  id:
    | 'two'
    | 'party'
    | 'bluff'
    | 'words'
    | 'cards'
    | 'casino'
    | 'boards'
    | 'action'
    | 'solo'
    | 'quick';
  title: string;
  games: string[];
}
export const SHELVES: Shelf[] = [
  {
    id: 'two',
    title: 'Two can play',
    games: [
      'wordhoard',
      'chess',
      'inkling',
      'reversi',
      'mancala',
      'dominoes',
      'ultimate',
      'maze',
      'tetra',
      'battleship',
      'zap',
      'crossword',
      'backgammon',
      'cambio',
      'eights',
      'fourrow',
      'go',
      'renju',
      'gofish',
      'blocks4',
      'war',
    ],
  },
  {
    id: 'party',
    title: 'Party games',
    games: [
      'mafia',
      'fish',
      'whereabouts',
      'wavelength',
      'slapstick',
      'fictionary',
      'scarecrow',
      'codenames',
      'avalon',
      'rps',
      'secret-hitler',
      'balance',
      'spoons',
      'roulette',
    ],
  },
  {
    id: 'bluff',
    title: 'Bluffs and secrets',
    games: [
      'avalon',
      'poker',
      'secret-hitler',
      'mafia',
      'fictionary',
      'cambio',
      'scarecrow',
      'whereabouts',
      'fish',
    ],
  },
  {
    id: 'words',
    title: 'Words and clues',
    games: [
      'buzzard',
      'codenames',
      'wordhoard',
      'crossword',
      'inkling',
      'keystone',
      'slapstick',
      'fictionary',
      'wavelength',
      'whereabouts',
      'balance',
    ],
  },
  {
    id: 'cards',
    title: 'Card games',
    games: [
      'hearts',
      'bridge',
      'fish',
      'poker',
      'blackjack',
      'uno',
      'peaks',
      'pyramid',
      'gofish',
      'durak',
      'eights',
      'solitaire',
      'cambio',
      'landlord',
      'spoons',
      'war',
    ],
  },
  {
    id: 'casino',
    title: 'Casino games',
    games: ['roulette', 'poker', 'blackjack', 'slots', 'craps', 'baccarat'],
  },
  {
    id: 'boards',
    title: 'Board games',
    games: [
      'chess',
      'catan',
      'reversi',
      'mancala',
      'snakes',
      'stars',
      'ultimate',
      'risk',
      'go',
      'renju',
      'backgammon',
      'fourrow',
      'monopoly',
      'wordhoard',
      'battleship',
      'blocks4',
      'mahjong',
    ],
  },
  {
    id: 'action',
    title: 'Aim, steer and race',
    games: [
      'billiards',
      'tetra',
      'maze',
      'minigolf',
      'zap',
      'battleship',
      'spoons',
      'snakes',
      'trapcat',
    ],
  },
  {
    id: 'solo',
    title: 'On your own',
    games: [
      'soundings',
      'solitaire',
      'sudoku',
      'kings',
      'fandango',
      'peaks',
      'crossword',
      'pyramid',
      'tetra',
      'fours',
      'keystone',
    ],
  },
  {
    id: 'quick',
    title: 'Quick ones',
    games: [
      'soundings',
      'tetra',
      'keystone',
      'sudoku',
      'yacht',
      'pairs',
      'trapcat',
      'peaks',
      'pyramid',
      'whereabouts',
      'inkling',
      'fours',
      'scarecrow',
      'fandango',
      'zap',
      'kings',
      'maze',
      'rps',
      'crossword',
      'billiards',
      'minigolf',
      'war',
      'roulette',
      'slots',
      'baccarat',
    ],
  },
];
