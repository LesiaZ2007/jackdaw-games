/**
 * The puzzles. Each is four groups of four, plainest first, written for Jackdaw. A word may seem to
 * fit two groups, but only one split uses all sixteen (bank.test.ts checks the counts, and `also`
 * lists every such decoy so the test can prove the split is the only one).
 */
export interface Group {
  name: string;
  words: string[];
}
export interface Puzzle {
  groups: Group[];
  /** Decoys: word → the other group (0-based) it could pass for. */
  also: Record<string, number>;
}

const RAW = `
Kinds of owl: barn, snowy, screech, eagle>1 | Golf scores: birdie, par, bogey, albatross | Farm buildings: silo, stable, coop, shed | ___storm: brain, thunder, sand, hail
Parts of a book: spine, cover, index>1, chapter | Fingers: ring, thumb, pinkie, middle | Boxing punches: jab, hook>3, cross, uppercut | Fishing gear: rod, reel, bait, net
Citrus fruit: lemon, grapefruit, pomelo, tangerine | Herbs: basil, parsley, thyme, dill | Gemstones: ruby, topaz, opal, garnet | Shades of green: lime>0, mint>1, olive, emerald>2
Card suits: hearts, spades, clubs, diamonds | Garden tools: rake, hoe, trowel, shears | On a ball field: base, plate, mound, dugout | Sandwiches: hero, melt, reuben, slider
Planets: mercury>1, venus, mars, saturn | Metals: tin, lead, nickel>2, copper | Coins: penny, dime, quarter, euro | Phases of the moon: full, new, crescent, gibbous
Dances: tango>3, waltz, salsa>1, foxtrot>3 | Dips: hummus, guacamole, ranch, queso | In Shakespeare: Hamlet, Othello, Macbeth, Puck | Spelling over the radio: alpha, bravo, echo, Romeo>2
Trees: oak, maple, willow, birch | At breakfast: waffle>3, pancake, omelet, bagel | Parts of a hand: palm>0, knuckle, thumb, finger | Hesitate: waver, pause, stall, falter
Chess pieces: king>1, queen>1, rook>2, bishop | Noble titles: duke, earl, baron, prince | Birds: crow, jay, wren, finch | Kinds of bed: twin, bunk, canopy, Murphy
Weather: rain, sleet, fog>2, hail>1 | Greetings: hello, howdy, welcome, hey | Muddled states: haze, daze, stupor, trance | Rain___: coat, bow, drop, forest
Pasta: penne, orzo, rigatoni, fusilli | Rodents: mouse>2, rat, gerbil, beaver | Computer gear: keyboard, screen>3, printer, cable>3 | Television: remote, channel, antenna, pilot
Farm animals: goat, sheep, cow, pig | Shoes: clog>2, pump, loafer, mule>0 | Obstruct: jam, block, plug, stop | Bits of bread: loaf, slice, heel>1, crumb
Light sleep: doze, snooze, nap, siesta | Smart: bright, clever, quick, brainy | On sheet music: sharp>1, flat>3, rest>0, clef | What Britons say: lift, lorry, biscuit, queue
Shapes: circle, square, oval, hexagon | In the desk drawer: stapler, tape, folder, clip | Baseball pitches: curve, slider, changeup, knuckleball | Haircuts: bob, buzz, fade, crop
Nuts: cashew, pecan, walnut, almond | Senses: touch, taste, smell, sight | Stretches of water: lake, strait, gulf, sound>1 | Horse colors: chestnut>0, palomino, roan, dapple
Dog breeds: boxer, poodle, beagle, pug | In a courtroom: judge, jury, bailiff, witness | Lose your footing: trip, stumble, tumble, topple | Underthings: briefs, trunks, slip>2, bloomers
Out in space: star>2, planet, moon, asteroid | Female animals: mare, ewe, hen, doe | Top of the bill: headliner, diva, lead, idol | Santa's reindeer: Dasher, Vixen>1, Cupid, Comet>0
Coffee orders: mocha, latte, Americano, espresso | Snakes: cobra, viper, mamba, boa | Islands: Java>0, Malta, Crete, Cuba | Coding languages: Python>1, Ruby, Swift, Rust
Kitchen tools: whisk, ladle, spatula, tongs | Vegetables: beet, leek, turnip, radish | Under the sink: pipe, faucet, drain, washer | Get the better of: best, rout, trounce, defeat
For cold days: sled, mittens, icicle, scarf | Body parts: elbow, knee, shin, hip | At a picnic: blanket, cooler, ants, lemonade | ___ball: basket>2, foot>1, snow, eye>1
They have branches: tree, bank, river, government | They have teeth: comb, saw, zipper, gear | They have keys: piano, map, laptop, janitor | They have eyes: potato, needle, storm, peacock
Hats: beret, fedora, bowler>1, beanie | At the bowling alley: pin, lane, gutter>2, strike>3 | On a roof: shingle, chimney, eaves, vent | Labor talk: union, picket, wage, contract
Tools: hammer, drill, wrench, clamp | Boats: canoe, raft, ferry, yacht | Finding your way: sonar, compass, chart, beacon | Same backward: level>0, radar>2, kayak>1, civic
To eat with: fork, spoon, chopsticks, spork | Joints: ankle, elbow, shoulder, hip | Garden decor: fountain, trellis, flamingo, sundial | Silent first letter: knife>0, gnome>2, wrist>1, psalm
Singing voices: tenor, alto, soprano, baritone | Just one: lone, single, solitary, unique | Come to rest: roost, settle, alight, land | Fish: bass>0, sole>1, perch>2, flounder
Fear: dread, terror, panic, fright | Movie genres: western, horror>0, comedy, musical | ___ chair: rocking, folding, high>3, arm | ___ school: summer, middle, art, driving
Cat___: nap, walk, nip, call | Bird___: bath, seed, song, brain | Horse___: shoe, play, power, radish | Dog___: house>1, sled, tag, ear
Cheeses: brie, gouda, feta, Swiss | In the bakery case: baguette, croissant, muffin, donut | Hoofed animals: stag, doe, fawn, elk | Slang for money: bread>1, dough, cheddar>0, bucks>2
Big cats: lion, tiger, puma, jaguar | States: Ohio, Maine, Utah, Idaho | Zodiac signs: Leo, Aries, Libra, Gemini | Typefaces: Arial, Courier, Impact, Georgia>1
Dogs: hound, mutt, pooch, pup | Bones: rib, skull, spine, pelvis | Trains: express, commuter, bullet, steam | Hiding a number: freight>2, often, bone, canine>0
Bags: suitcase, duffel, backpack, tote | Show approval: clap, whoop, applaud, whistle | Animal sounds: bark>3, moo, hiss, roar | Parts of a tree: trunk>0, root>1, branch, leaf
Little: teeny, wee, petite, mini | In order: first, third, fourth, tenth | Stretches of time: second>1, minute>0, hour>3, decade | Happy ___: meal, ending, camper, birthday
In a wizard's kit: wand, potion, charm, cauldron | Soccer: goal, pitch, corner, penalty | Follow: tail, trail, stalk, track | Things you cast: spell>0, shadow>2, vote, net>1
Parts of a bird: beak, feather, talon, crest | At the window: pane, sill, shutter, blinds | Recognition: kudos, credit, praise, honor | In a theater: curtain>1, wings>0, spotlight, props>2
Potatoes: mashed, baked>1, fried>1, scalloped | Eggs: poached>2, scrambled, deviled, pickled | Stolen: swiped, pinched, nicked, lifted | Worn out: beat, spent, drained, wiped
On the road: cone>1, light, sign, jam | At the ice cream shop: scoop, sundae, sprinkles, float | Kinds of tea: green>3, black>3, herbal, chai | Karate belts: blue, yellow, brown, orange
Butter___: fly, cup>1, milk, scotch | Paper ___: clip, trail, towel, weight | Rock ___: star, band>3, bottom, garden | Rubber ___: duck, stamp, glove, cement
Drinks: juice, soda, milk, water | On your face: nose, chin, cheek, brow | Snow White's friends: Happy, Sleepy, Grumpy, Doc | Sound like letters: sea, tea>0, eye>1, why
Fasteners: screw, nail>2, rivet, staple | Keyboard keys: shift, escape>3, enter, delete | At the nail salon: polish, file, buff, trim | Get out of here: bolt>0, run, split, scram
A school day: recess, lunch, homeroom, gym | A little bit: pinch, smidgen, touch, hint | Organs: stomach, liver, intestine, gallbladder | Punctuation: colon>2, dash>1, comma, period>0
Farm birds: duck, hen, turkey, rooster | Gloomy: down, glum, low, sullen | With a cold drink: cup, lid, sleeve, ice | ___berry: straw>2, blue>1, goose>0, rasp
`;

export const PUZZLES: Puzzle[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const also: Record<string, number> = {};
    const groups = line.split(' | ').map((g) => {
      const cut = g.indexOf(': ');
      const words = g
        .slice(cut + 2)
        .split(', ')
        .map((w) => {
          const [word, other] = w.trim().split('>') as [string, string?];
          if (other !== undefined) also[word] = Number(other);
          return word;
        });
      return { name: g.slice(0, cut), words };
    });
    return { groups, also };
  });
