/**
 * The phrases, by kind. Letters and spaces only, no word longer than thirteen letters and no phrase
 * longer than twenty-four, so every one fits a phone (bank.test.ts checks).
 */
export const KINDS = {
  animals: 'Animal',
  food: 'Food and drink',
  places: 'Place',
  home: 'Around the house',
  sayings: 'Saying',
} as const;
export type Kind = keyof typeof KINDS;

const list = (s: string): string[] =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

export const BANK: Record<Kind, string[]> = {
  animals: list(`
    snowy owl, sea otter, giant squid, honey badger, red panda, humpback whale, barn swallow,
    praying mantis, mountain goat, electric eel, flying squirrel, arctic fox, golden eagle,
    leopard gecko, hermit crab, blue whale, polar bear, emperor penguin, komodo dragon, sea turtle,
    great white shark, monarch butterfly, river dolphin, prairie dog, bald eagle, tree frog,
    snapping turtle, black widow, king cobra, guinea pig, dragonfly, hedgehog, porcupine, armadillo,
    chameleon, wolverine, jellyfish, woodpecker, chipmunk, platypus`),
  food: list(`
    grilled cheese, banana bread, apple cider, hot chocolate, garlic bread, maple syrup, pumpkin pie,
    fried rice, onion rings, chicken noodle soup, peanut butter, lemon meringue pie, french toast,
    mashed potatoes, orange juice, blueberry muffin, spaghetti and meatballs, cinnamon roll,
    vanilla ice cream, scrambled eggs, trail mix, sweet potato, black coffee, rice pudding, egg salad,
    sourdough, guacamole, dumplings, marshmallow, artichoke, pancakes, gingerbread, lasagna,
    strawberry jam, iced tea, cheesecake, popcorn, pickle, burrito, lemonade`),
  places: list(`
    grand canyon, mount everest, amazon river, new zealand, great barrier reef, south africa,
    niagara falls, north pole, golden gate bridge, sahara desert, buckingham palace, costa rica,
    eiffel tower, great wall of china, stonehenge, times square, hawaii, iceland, venice, yellowstone,
    dead sea, death valley, machu picchu, loch ness, easter island, san francisco, panama canal,
    mediterranean sea, taj mahal, lake victoria, transylvania, new orleans, hong kong, cape town,
    mexico city, bermuda, madagascar, greenland, istanbul, reykjavik`),
  home: list(`
    rocking chair, light bulb, front door, washing machine, picture frame, junk drawer, coffee table,
    alarm clock, ceiling fan, shower curtain, welcome mat, rolling pin, paper towel, window sill,
    dust bunny, ironing board, kitchen sink, spiral staircase, remote control, bunk bed, smoke alarm,
    cutting board, laundry basket, vacuum cleaner, house keys, bookshelf, chandelier, fireplace,
    toothbrush, doorbell, mailbox, corkscrew, refrigerator, wheelbarrow, mousetrap, candlestick,
    teapot, hammock, umbrella stand, garden hose`),
  sayings: list(`
    piece of cake, break the ice, spill the beans, under the weather, once in a blue moon,
    hit the road, better late than never, cat got your tongue, bite the bullet, cut to the chase,
    wild goose chase, on thin ice, the last straw, hold your horses, beat around the bush,
    early bird, cold turkey, back to square one, call it a day, up in the air,
    easy does it, out of the blue, tip of the iceberg, in hot water, over the moon, night owl,
    raining cats and dogs, a drop in the bucket, rise and shine, long story short, no strings attached,
    time flies, down to earth, last but not least, fish out of water, sitting duck, so far so good,
    practice makes perfect, speak of the devil`),
};

/** The kind of every phrase, for a hint and for the bots. */
export const phrasesOf = (kind: Kind | 'any'): { text: string; kind: Kind }[] =>
  (Object.keys(BANK) as Kind[])
    .filter((k) => kind === 'any' || k === kind)
    .flatMap((k) => BANK[k].map((text) => ({ text, kind: k })));
