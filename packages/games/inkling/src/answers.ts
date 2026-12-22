/**
 * Words the game may pick, chosen by hand: everyday words nobody will argue about. No plurals made
 * with a plain S, no past tenses made with
 * -ed, nothing rude. Guesses may be any word in the big list.
 */
const LISTS: Record<number, string> = {
  5: `about above acorn actor adapt admit adopt adult after again agent agree ahead alarm album alert
alike alive allow alloy alone along aloud alpha altar amber amuse angel anger angle ankle apart apple apply
apron arena argue arise armor aroma arrow aside asset atlas attic audio audit avoid awake award aware awful
bacon badge bagel baker basic basil basin batch beach beard beast begin being below bench berry birch birth
black blade blame blank blast blaze blend bless blind blink block bloom blown blues bluff blunt blush board
boast bonus boost booth brain brake brand brass brave bread break breed brick bride brief bring brisk broad
broom broth brown brush build built bunch burst cabin cable camel candy canoe cargo carry carve catch cause
cedar chain chair chalk charm chart chase cheap check cheek cheer chess chest chief child chili chill chord
chore cider cigar claim clasp class clean clear clerk click cliff climb cloak clock close cloth cloud clown
coach coast cobra cocoa coral couch cough could count court cover crack craft crane crash crawl crazy cream
creek crest crisp cross crowd crown crumb crust curve cycle daily dairy daisy dance decay delay delta dense
depth diary digit diner ditch diver dodge doubt dough dozen draft drain drama dream dress drift drill drink
drive eager eagle early earth easel elbow elder elect empty enemy enjoy enter entry equal error essay event
every exact exist extra fable faith false fancy feast fence ferry fetch fever fiber field fifty fight final
flame flash fleet flesh float flock flood floor flour fluid flute focus foggy force forge forty found frame
fresh front frost fruit fudge funny gauge ghost giant given glare glass gleam globe gloom glory glove goose
grace grade grain grand grant grape graph grasp grass gravy great green greet grief grill groan groom group
grove guard guess guest guide habit happy harsh haste hatch haunt heart heavy hedge hello hinge hobby honey
honor horse hotel hound house human humor hurry ideal image index inner input ivory jelly jewel joint joker
juice jumbo kayak kiosk kneel knife knock label labor ladle large laser latch later laugh layer learn lemon
level lever light lilac limit linen liver llama local lodge logic loose lower loyal lucky lunar lunch magic
major maple march marsh match maybe mayor medal melon mercy merit merry metal meter minor minus model moist
money month moose moral motor mound mount mouse mouth movie muddy mural music nasty navel nerve never night
noble noise north novel nurse ocean offer often olive onion opera orbit order organ other otter outer owner
paint panda panel paper party pasta paste patch pause peace peach pearl pedal penny perch phase phone photo
piano piece pilot pinch pitch pizza place plain plane plant plate plaza plead pluck plumb plume plush point
polar porch pouch pound power press price pride prime print prize proof proud prune pulse punch pupil puppy
purse quack quail queen quest quick quiet quilt quite quote radar radio rainy raise ranch range rapid raven
reach react ready realm rebel relax reply rhyme rider ridge rifle right rigid rinse risky rival river roast
robin robot rocky rough round route royal rugby ruler rural salad salsa salty sauce scale scare scarf scene
scent scoop scope score scout scrap seven shade shake shape share shark sharp sheep sheet shelf shell shift
shine shiny shirt shock shore short shout shove shrug sight silky silly since siren skate skill skirt skull
slate sleep slice slide slope small smart smell smile smoke snack snail snake sneak snore solar solid solve
sorry sound south space spare spark speak spear speed spell spend spice spike spill spine spoon sport spray
squad stack staff stage stain stair stake stale stamp stand stare start state steak steam steel steep steer
stern stick stiff still sting stone stool store stork storm story stove straw strip study stump style sugar
sunny super surge swamp swarm sweat sweep sweet swift swing sword syrup table taste teach thank theme there
thick thief thing think third thorn three throw thumb tiger tight timer title toast today token tooth topic
torch total touch tough towel tower toxic trace track trade trail train trash treat trend trial tribe trick
truck trunk trust truth tulip tunic twice twist ultra uncle under union unite unity until upper upset urban
usual vague valid value vapor vault video visit vital vivid vocal voice wagon waist waste watch water weary
weave wedge weigh whale wheat wheel where which while whole whose width witch woman world worry worth wound
wrist write wrong yacht yeast yield young youth zebra`,
  4: `able acid aged also arch area army atom aunt away baby back bake ball band bank barn bath bead beak beam
bean bear beat bell belt bend best bike bird bite blue boat body bold bone book boot born both bowl brew
bulb bump burn bush busy cafe cage cake calm camp cape card care cart case cash cave chat chef chin chip
city clam clap claw clay clip club clue coal coat code coin cold comb cone cook cool copy cord corn cost
cozy crab crew crop crow cube curl dark dart dash data date dawn deal deep deer desk dice dirt dish dive
dock door dove down drip drop drum duck dusk dust each earn east easy echo edge envy even ever exam exit
face fact fair fall farm fast fern film find fire fish five flag flat flip flow foam foil fold folk food
foot fork form fort four free frog fuel full game gate gift give glad glow glue goal goat gold golf good
grab gray grid grip grow gulf hail hair half hall hand hard harp hawk head heat help herb hero hide high
hike hill hint hive hold hole home hood hook hope horn host hour huge hunt idea inch iron item jazz jeep
join joke jump just keen keep kick kind king kite knee knot lace lake lamb lamp land lane last late lawn
lazy lead leaf leak lean left lens life lift lime line lion list live loaf lock loft long look loop loud
love luck lung mail main make many map mark mask maze meal mean melt menu milk mill mint mist moon more
moss most moth move much myth nail name navy near neat neck need nest next nice noon nose note oath obey
odor once only open oven over pack page pair palm park part past path peak pear pine pink pipe plan play
plot plug plum plus poem poet pole pond pony pool port pour pull pump pure push quiz race rack raft rain
ramp rare read real rest rice rich ride ring ripe rise road rock role roll roof room root rope rose ruby
rule rush rust safe sail salt same sand save seal seat seed self send shed ship shoe shop show shut side
sign silk sing sink size skin skip slam sled slip slow snap snow soap sock soda sofa soft soil some song
soon soup sour spin spot star stay stem step stew stir stop such suit surf swan swim tail take tale talk
tall tank tape task team tent text tide tidy tile time tiny toad tone tool tour town trap tray tree trim
trip true tube tuna turn twin type unit upon vase vast verb very vest vine vote wage wait wake walk wall
warm wash wave weak wear weed week well west what when whip wide wild wind wine wing wink wire wise wish
wolf wood wool word work worm wrap yard yarn year yoga zero zone`,
  6: `absorb accent across action active advice afford almond always amount anchor animal answer appear arrive
artist asleep attach autumn bakery ballet banana banner barrel basket battle beacon beaver before beside
better beyond bitter blanket border borrow bottle bottom bounce branch breath breeze bridge bright bronze
bubble bucket budget butter button camera candle canyon carbon career carpet carrot castle casual cattle
celery center cereal chance change cheese cherry choice chorus circle circus clever clinic closet cobweb
coffee collar column comedy cookie copper corner cotton couple cousin create credit cruise custom damage
danger debate decide defend degree desert design detail device dinner direct doctor dollar donkey double
dragon drawer driver during easily eating editor effort eleven empire engine enough escape evening expert
fabric family famous farmer father feather fiddle figure finger finish flavor flight flower follow forest
forget formal fossil fourth freeze friend frozen future galaxy garage garden garlic gather gentle ginger
giggle glance global golden gossip gravel ground growth guitar hammer handle harbor health helmet hidden
hockey hollow honest humble hunger hungry iceberg impact income indoor injury insect inside invent island
jacket jigsaw jungle kettle kitten ladder lagoon launch lawyer leader legend lesson letter liquid listen
little lively lizard locker magnet marble margin market master meadow medium member memory middle minute
mirror mitten modern moment monkey mosaic mother motion muffin museum muscle mystic napkin narrow nation
nature nearby needle nephew nickel noodle normal notice number object office orange orchid origin outfit
oyster packet palace parade parent parrot pastry patrol pattern peanut pebble pencil people pepper period
person phrase picnic pillow pirate planet plenty pocket poetry police polish potato powder prince prison
profit prompt proper public puddle puppet purple puzzle rabbit racket random rather reason recipe record
reduce remain remind remote repair rescue result return reward ribbon riddle ripple rocket rubber saddle
safety salmon sample sandal school screen script search season second secret select shadow shield shiver
silent silver simple singer sister sketch slight smooth soccer social socket spider spiral spirit splash
sponge spring square stable statue steady stereo sticky stormy strange stream street strong studio summer
sunset supper switch symbol system talent target temple tennis thirty thread throat ticket timber tissue
toilet tomato tongue travel treaty trophy tunnel turkey turtle twelve twenty unique unlock useful vacuum
valley vanish velvet violin visual volume voyage waffle walnut wander warmth weapon weekly weight window
winter wizard wonder wooden yellow zipper`,
};

const cache = new Map<number, string[]>();

/** The hand-picked answers of one length. */
export function answersOf(length: number): string[] {
  let list = cache.get(length);
  if (!list) {
    list = [...new Set((LISTS[length] ?? '').split(/\s+/).filter((w) => w.length === length))];
    cache.set(length, list);
  }
  return list;
}
