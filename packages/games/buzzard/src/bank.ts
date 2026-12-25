/**
 * Every clue, five to a category from easy to hard, and the last clues. Each was checked against
 * the Wikipedia page in `src`; the everyday second meanings in "Hidden Birds" aren't on those
 * pages. Server only: the screens must never import this file.
 */

export interface Clue {
  q: string;
  a: string;
  /** Other answers that are just as right. */
  alt?: string[];
  /** The Wikipedia page it was checked against. */
  src: string;
}
export interface Category {
  name: string;
  clues: Clue[];
}

export const CATEGORIES: Category[] = [
  {
    name: 'Birds of a Feather',
    clues: [
      {
        q: 'The largest living bird, it can’t fly but can sprint at 43 miles an hour',
        a: 'Ostrich',
        alt: ['common ostrich'],
        src: 'Common ostrich',
      },
      {
        q: 'This wader gets its pink color from its food, and often stands on one leg',
        a: 'Flamingo',
        src: 'Flamingo',
      },
      {
        q: 'This tiny nectar drinker can hover like a helicopter',
        a: 'Hummingbird',
        src: 'Hummingbird',
      },
      {
        q: 'This bird of prey is the fastest animal on Earth when it dives',
        a: 'Peregrine falcon',
        alt: ['peregrine'],
        src: 'Peregrine falcon',
      },
      {
        q: 'Legend says the Crown will fall if these black birds ever leave the Tower of London',
        a: 'Ravens',
        alt: ['raven'],
        src: 'Ravens of the Tower of London',
      },
    ],
  },
  {
    name: 'Bones and Bodies',
    clues: [
      { q: 'This part of the eye gives it its color', a: 'Iris', src: 'Iris (anatomy)' },
      {
        q: 'The longest bone in the human body',
        a: 'Femur',
        alt: ['thigh bone', 'thighbone'],
        src: 'Femur',
      },
      {
        q: 'The largest internal organ, and the only one that can grow back lost tissue',
        a: 'Liver',
        src: 'Liver',
      },
      {
        q: 'This gland in the neck, shaped like a butterfly, helps set how fast the body uses energy',
        a: 'Thyroid',
        alt: ['thyroid gland'],
        src: 'Thyroid',
      },
      {
        q: 'The smallest named bone in the body, found in the middle ear',
        a: 'Stapes',
        alt: ['stirrup'],
        src: 'Stapes',
      },
    ],
  },
  {
    name: 'Capital Letters',
    clues: [
      { q: 'Ottawa is the capital of this country', a: 'Canada', src: 'Ottawa' },
      { q: 'Its capital is Reykjavik', a: 'Iceland', src: 'Reykjavík' },
      { q: 'This country’s capital is Canberra', a: 'Australia', src: 'Canberra' },
      {
        q: 'Bolivia’s seat of government, high in the Andes, has a name that means “peace”',
        a: 'La Paz',
        src: 'La Paz',
      },
      {
        q: 'Kazakhstan renamed its capital Nur-Sultan in 2019, then in 2022 went back to this name',
        a: 'Astana',
        src: 'Astana',
      },
    ],
  },
  {
    name: 'Planet Parade',
    clues: [
      { q: 'The largest planet in the solar system', a: 'Jupiter', src: 'Jupiter' },
      { q: 'The hottest planet, though it isn’t the closest to the Sun', a: 'Venus', src: 'Venus' },
      {
        q: 'Olympus Mons, the tallest known volcano on any planet, stands here',
        a: 'Mars',
        src: 'Olympus Mons',
      },
      {
        q: 'Titan, a moon with a thick atmosphere, circles this planet',
        a: 'Saturn',
        src: 'Titan (moon)',
      },
      {
        q: 'This planet spins on its side, tipped over by about 98 degrees',
        a: 'Uranus',
        src: 'Uranus',
      },
    ],
  },
  {
    name: 'In the Kitchen',
    clues: [
      { q: 'Guacamole starts with this fruit', a: 'Avocado', src: 'Guacamole' },
      {
        q: 'Hummus is made mainly from this legume',
        a: 'Chickpeas',
        alt: ['chickpea', 'garbanzo', 'garbanzo beans'],
        src: 'Hummus',
      },
      {
        q: 'Tofu is made from the milk of this bean',
        a: 'Soybean',
        alt: ['soy', 'soya', 'soya bean', 'soy bean'],
        src: 'Tofu',
      },
      {
        q: 'Tahini is a paste made from these seeds',
        a: 'Sesame',
        alt: ['sesame seeds'],
        src: 'Tahini',
      },
      {
        q: 'This crimson spice, which can top $5,000 a kilogram, comes from a crocus flower',
        a: 'Saffron',
        src: 'Saffron',
      },
    ],
  },
  {
    name: 'Elementary',
    clues: [
      { q: 'The lightest element', a: 'Hydrogen', src: 'Hydrogen' },
      { q: 'Its symbol is Au', a: 'Gold', src: 'Gold' },
      {
        q: 'The only metal that is liquid at everyday room temperature',
        a: 'Mercury',
        alt: ['quicksilver'],
        src: 'Mercury (element)',
      },
      {
        q: 'This gas makes up about 78 percent of Earth’s atmosphere',
        a: 'Nitrogen',
        src: 'Nitrogen',
      },
      {
        q: 'The chemical symbol for this metal is W',
        a: 'Tungsten',
        alt: ['wolfram'],
        src: 'Tungsten',
      },
    ],
  },
  {
    name: 'Shakespeare in Short',
    clues: [
      {
        q: 'Two teenagers from feuding families in Verona fall in love',
        a: 'Romeo and Juliet',
        src: 'Romeo and Juliet',
      },
      {
        q: 'A prince of Denmark is told by a ghost to avenge his father',
        a: 'Hamlet',
        src: 'Hamlet',
      },
      { q: 'Three witches tell a Scottish general he will be king', a: 'Macbeth', src: 'Macbeth' },
      {
        q: 'An aging king splits his realm among his daughters by asking how much they love him',
        a: 'King Lear',
        src: 'King Lear',
      },
      {
        q: 'Prospero, a sorcerer, lives on an island with his daughter Miranda',
        a: 'The Tempest',
        alt: ['Tempest'],
        src: 'The Tempest',
      },
    ],
  },
  {
    name: 'Long Rivers',
    clues: [
      { q: 'Cairo stands on this river', a: 'Nile', alt: ['the Nile'], src: 'Nile' },
      { q: 'London’s river', a: 'Thames', alt: ['River Thames'], src: 'River Thames' },
      {
        q: 'This river carved the Grand Canyon',
        a: 'Colorado',
        alt: ['Colorado River'],
        src: 'Colorado River',
      },
      {
        q: 'The longest river in Asia',
        a: 'Yangtze',
        alt: ['Yangtse', 'Yangzi', 'Yangtze River', 'Chang Jiang', 'Changjiang'],
        src: 'Yangtze',
      },
      {
        q: 'Vienna, Bratislava, Budapest and Belgrade all stand on this river',
        a: 'Danube',
        alt: ['the Danube'],
        src: 'Danube',
      },
    ],
  },
  {
    name: 'Painted',
    clues: [
      {
        q: 'She smiles in the Louvre, painted by Leonardo da Vinci',
        a: 'Mona Lisa',
        alt: ['La Gioconda'],
        src: 'Mona Lisa',
      },
      {
        q: 'He painted “The Starry Night” from his asylum window',
        a: 'Vincent van Gogh',
        alt: ['van Gogh'],
        src: 'The Starry Night',
      },
      {
        q: 'He painted the ceiling of the Sistine Chapel',
        a: 'Michelangelo',
        src: 'Sistine Chapel ceiling',
      },
      {
        q: 'This Mexican artist painted “The Two Fridas”',
        a: 'Frida Kahlo',
        alt: ['Kahlo'],
        src: 'The Two Fridas',
      },
      {
        q: '“Girl with a Pearl Earring” is by this Dutch painter',
        a: 'Johannes Vermeer',
        alt: ['Vermeer', 'Jan Vermeer'],
        src: 'Girl with a Pearl Earring',
      },
    ],
  },
  {
    name: 'Myths of Greece',
    clues: [
      { q: 'King of the gods, he throws thunderbolts', a: 'Zeus', src: 'Zeus' },
      {
        q: 'Anyone who looked at this snake-haired Gorgon turned to stone',
        a: 'Medusa',
        src: 'Medusa',
      },
      { q: 'He flew too near the Sun on wings of feathers and wax', a: 'Icarus', src: 'Icarus' },
      { q: 'This winged horse sprang from a Gorgon’s blood', a: 'Pegasus', src: 'Pegasus' },
      { q: 'This Titan was made to hold up the sky', a: 'Atlas', src: 'Atlas (mythology)' },
    ],
  },
  {
    name: 'On the Chessboard',
    clues: [
      { q: 'This piece only ever moves diagonally', a: 'Bishop', src: 'Bishop (chess)' },
      {
        q: 'The chess piece that moves in an L and jumps over others',
        a: 'Knight',
        src: 'Knight (chess)',
      },
      { q: 'A move of two pieces at once, a king and a rook', a: 'Castling', src: 'Castling' },
      {
        q: 'In 1997 this IBM computer beat Garry Kasparov',
        a: 'Deep Blue',
        src: 'Deep Blue (chess computer)',
      },
      {
        q: 'The two-word French name for a pawn capture made in passing',
        a: 'En passant',
        src: 'En passant',
      },
    ],
  },
  {
    name: 'Animal Families',
    clues: [
      { q: 'A baby kangaroo is called this', a: 'Joey', src: 'Kangaroo' },
      {
        q: 'An animal that eats both plants and meat is called this',
        a: 'Omnivore',
        src: 'Omnivore',
      },
      { q: 'A young swan', a: 'Cygnet', src: 'Swan' },
      { q: 'A male duck', a: 'Drake', src: 'Duck' },
      { q: 'A female fox', a: 'Vixen', src: 'Red fox' },
    ],
  },
  {
    name: 'Inventions',
    clues: [
      {
        q: 'In 1876 Alexander Graham Bell got a patent for this',
        a: 'Telephone',
        alt: ['phone'],
        src: 'Alexander Graham Bell',
      },
      {
        q: 'The Wright brothers made the first controlled, powered flight of one of these in 1903',
        a: 'Airplane',
        alt: ['aeroplane', 'plane'],
        src: 'Wright brothers',
      },
      {
        q: 'Johannes Gutenberg invented this machine in the 1400s',
        a: 'Printing press',
        alt: ['movable type printing press'],
        src: 'Johannes Gutenberg',
      },
      {
        q: 'Alfred Nobel is best known for inventing this explosive',
        a: 'Dynamite',
        src: 'Alfred Nobel',
      },
      {
        q: 'George de Mestral thought of this fastener after burrs stuck to his dog',
        a: 'Velcro',
        alt: ['hook and loop', 'hook-and-loop fastener'],
        src: 'George de Mestral',
      },
    ],
  },
  {
    name: 'Islands',
    clues: [
      { q: 'Lemurs are native only to this island', a: 'Madagascar', src: 'Lemur' },
      { q: 'The largest island in the world', a: 'Greenland', src: 'Greenland' },
      {
        q: 'The giant stone statues called moai stand here',
        a: 'Easter Island',
        alt: ['Rapa Nui'],
        src: 'Moai',
      },
      {
        q: 'Charles Darwin collected finches on these Pacific islands',
        a: 'Galápagos',
        alt: ['Galapagos Islands'],
        src: 'Galápagos Islands',
      },
      {
        q: 'Palermo is the capital of this island, the largest in the Mediterranean',
        a: 'Sicily',
        src: 'Sicily',
      },
    ],
  },
  {
    name: 'Number, Please',
    clues: [
      { q: 'Sides on a hexagon', a: 'Six', alt: ['6'], src: 'Hexagon' },
      {
        q: 'Squares on a chessboard',
        a: 'Sixty-four',
        alt: ['64', 'sixty four'],
        src: 'Chessboard',
      },
      { q: 'Strings on a standard violin', a: 'Four', alt: ['4'], src: 'Violin' },
      { q: 'Hearts in an octopus', a: 'Three', alt: ['3'], src: 'Octopus' },
      {
        q: 'Keys on a standard modern piano',
        a: 'Eighty-eight',
        alt: ['88', 'eighty eight'],
        src: 'Piano',
      },
    ],
  },
  {
    name: 'Storybook',
    clues: [
      {
        q: 'She follows a White Rabbit down a hole',
        a: 'Alice',
        src: "Alice's Adventures in Wonderland",
      },
      { q: 'This wooden puppet’s nose grows when he lies', a: 'Pinocchio', src: 'Pinocchio' },
      {
        q: 'This bear from the Hundred Acre Wood loves honey',
        a: 'Winnie-the-Pooh',
        alt: ['Pooh', 'Winnie the Pooh', 'Pooh Bear'],
        src: 'Winnie-the-Pooh',
      },
      {
        q: 'In this Hans Christian Andersen story, something small is hidden under twenty mattresses',
        a: 'The Princess and the Pea',
        src: 'The Princess and the Pea',
      },
      {
        q: 'This French aviator wrote “The Little Prince”',
        a: 'Antoine de Saint-Exupéry',
        alt: ['Saint-Exupery', 'Exupery'],
        src: 'The Little Prince',
      },
    ],
  },
  {
    name: 'Weather Report',
    clues: [
      { q: 'The still center of a hurricane', a: 'Eye', alt: ['the eye'], src: 'Eye (cyclone)' },
      {
        q: 'Frozen lumps that fall in thunderstorms, sometimes as big as golf balls',
        a: 'Hail',
        alt: ['hailstones', 'hailstone'],
        src: 'Hail',
      },
      {
        q: 'The Enhanced Fujita scale rates these',
        a: 'Tornadoes',
        alt: ['tornado'],
        src: 'Enhanced Fujita scale',
      },
      { q: 'An instrument that measures air pressure', a: 'Barometer', src: 'Barometer' },
      {
        q: 'These wispy clouds high in the sky are named from the Latin for “curl”',
        a: 'Cirrus',
        alt: ['cirrus clouds'],
        src: 'Cirrus cloud',
      },
    ],
  },
  {
    name: 'Strings and Keys',
    clues: [
      {
        q: 'This instrument, popular in Hawaii, usually has four strings',
        a: 'Ukulele',
        alt: ['uke'],
        src: 'Ukulele',
      },
      { q: 'A sitar is most closely tied to the music of this country', a: 'India', src: 'Sitar' },
      {
        q: 'Antonio Stradivari is best known for making these',
        a: 'Violins',
        alt: ['violin'],
        src: 'Antonio Stradivari',
      },
      {
        q: 'The largest and lowest of the usual orchestra’s bowed strings',
        a: 'Double bass',
        alt: [
          'bass',
          'contrabass',
          'string bass',
          'upright bass',
          'acoustic bass',
          'bull fiddle',
          'bass fiddle',
        ],
        src: 'Double bass',
      },
      {
        q: 'The full name of the piano, from the Italian for soft and loud',
        a: 'Pianoforte',
        alt: ['fortepiano', 'piano forte'],
        src: 'Piano',
      },
    ],
  },
  {
    name: 'Under the Sea',
    clues: [
      { q: 'The largest animal ever known to have lived', a: 'Blue whale', src: 'Blue whale' },
      {
        q: 'Off Queensland, the largest coral reef system in the world',
        a: 'Great Barrier Reef',
        src: 'Great Barrier Reef',
      },
      {
        q: 'The males of this fish with a horse-like head carry the young',
        a: 'Seahorse',
        alt: ['sea horse'],
        src: 'Seahorse',
      },
      {
        q: 'The deepest known part of the ocean, in the western Pacific',
        a: 'Mariana Trench',
        alt: ['Marianas Trench', 'Challenger Deep'],
        src: 'Mariana Trench',
      },
      {
        q: 'Clownfish shelter among the stinging tentacles of this animal',
        a: 'Sea anemone',
        alt: ['anemone', 'sea anemones', 'anemones'],
        src: 'Amphiprioninae',
      },
    ],
  },
  {
    name: 'Sweet Tooth',
    clues: [
      { q: 'Bees make it from nectar', a: 'Honey', src: 'Honey' },
      {
        q: 'Chocolate is made from the seeds of this tree',
        a: 'Cacao',
        alt: ['cocoa', 'cacao tree', 'cocoa tree', 'Theobroma cacao'],
        src: 'Chocolate',
      },
      {
        q: 'Marzipan is made from sugar and these ground nuts',
        a: 'Almonds',
        alt: ['almond'],
        src: 'Marzipan',
      },
      {
        q: 'This filo pastry with nuts and syrup was a treat of the Ottoman court',
        a: 'Baklava',
        src: 'Baklava',
      },
      {
        q: 'This meringue dessert is named after a Russian ballerina',
        a: 'Pavlova',
        src: 'Pavlova (dessert)',
      },
    ],
  },
  {
    name: 'Famous Ships',
    clues: [
      { q: 'It hit an iceberg in April 1912', a: 'Titanic', alt: ['RMS Titanic'], src: 'Titanic' },
      {
        q: 'It carried the Pilgrims to America in 1620',
        a: 'Mayflower',
        alt: ['the Mayflower'],
        src: 'Mayflower',
      },
      {
        q: 'Charles Darwin sailed around the world on this ship',
        a: 'Beagle',
        alt: ['HMS Beagle'],
        src: 'HMS Beagle',
      },
      {
        q: 'Ernest Shackleton’s ship, crushed by Antarctic ice in 1915',
        a: 'Endurance',
        src: 'Endurance (1912 ship)',
      },
      {
        q: 'Henry VIII’s warship, raised from the seabed in 1982',
        a: 'Mary Rose',
        alt: ['the Mary Rose'],
        src: 'Mary Rose',
      },
    ],
  },
  {
    name: 'Flags',
    clues: [
      { q: 'This country’s flag has a red maple leaf', a: 'Canada', src: 'Flag of Canada' },
      { q: 'A red circle on white', a: 'Japan', src: 'Flag of Japan' },
      { q: 'A white cross on a red square', a: 'Switzerland', src: 'Flag of Switzerland' },
      { q: 'The only national flag that is not a rectangle', a: 'Nepal', src: 'Flag of Nepal' },
      { q: 'A cedar tree stands on this flag', a: 'Lebanon', src: 'Flag of Lebanon' },
    ],
  },
  {
    name: 'Tall Things',
    clues: [
      {
        q: 'This tower in Paris was built for the 1889 World’s Fair',
        a: 'Eiffel Tower',
        src: 'Eiffel Tower',
      },
      {
        q: 'The highest mountain above sea level',
        a: 'Mount Everest',
        alt: ['Everest'],
        src: 'Mount Everest',
      },
      {
        q: 'The tallest building in the world stands in this city',
        a: 'Dubai',
        src: 'Burj Khalifa',
      },
      {
        q: 'The highest mountain in Africa',
        a: 'Kilimanjaro',
        alt: ['Mount Kilimanjaro'],
        src: 'Mount Kilimanjaro',
      },
      {
        q: 'The tallest living kind of tree, found on the coast of California',
        a: 'Coast redwood',
        alt: ['redwood', 'California redwood', 'coastal redwood', 'Sequoia sempervirens'],
        src: 'Sequoia sempervirens',
      },
    ],
  },
  {
    name: 'Languages',
    clues: [
      { q: 'Most people in Brazil speak this language', a: 'Portuguese', src: 'Brazil' },
      { q: 'The word “aloha” comes from this language', a: 'Hawaiian', src: 'Aloha' },
      {
        q: 'This Chinese language has nearly a billion native speakers',
        a: 'Mandarin',
        alt: ['Mandarin Chinese'],
        src: 'Mandarin Chinese',
      },
      { q: 'The alphabet of this language is called Hangul', a: 'Korean', src: 'Hangul' },
      {
        q: 'L. L. Zamenhof invented this language so that the world could share one',
        a: 'Esperanto',
        src: 'Esperanto',
      },
    ],
  },
  {
    name: 'Ancient Egypt',
    clues: [
      {
        q: 'The monument at Giza with a lion’s body and a human head',
        a: 'Great Sphinx',
        alt: ['Sphinx', 'the Sphinx'],
        src: 'Great Sphinx of Giza',
      },
      {
        q: 'The boy king whose tomb was found in 1922',
        a: 'Tutankhamun',
        alt: ['King Tut', 'Tutankhamen', 'Tut'],
        src: 'Tutankhamun',
      },
      {
        q: 'A paper-like sheet made from a reed that grew by the Nile',
        a: 'Papyrus',
        src: 'Papyrus',
      },
      { q: 'This stone let scholars read hieroglyphs', a: 'Rosetta Stone', src: 'Rosetta Stone' },
      { q: 'The jackal-headed god of the dead', a: 'Anubis', src: 'Anubis' },
    ],
  },
  {
    name: 'Space Race',
    clues: [
      {
        q: 'The first person to walk on the Moon',
        a: 'Neil Armstrong',
        alt: ['Armstrong'],
        src: 'Neil Armstrong',
      },
      { q: 'The first human in space', a: 'Yuri Gagarin', alt: ['Gagarin'], src: 'Yuri Gagarin' },
      {
        q: 'The first artificial satellite, launched in 1957',
        a: 'Sputnik',
        alt: ['Sputnik 1'],
        src: 'Sputnik 1',
      },
      { q: 'The first animal to orbit the Earth, a dog', a: 'Laika', src: 'Laika' },
      {
        q: 'The first woman in space, in 1963',
        a: 'Valentina Tereshkova',
        alt: ['Tereshkova'],
        src: 'Valentina Tereshkova',
      },
    ],
  },
  {
    name: 'Board and Table',
    clues: [
      {
        q: 'This game has properties called Boardwalk and Park Place',
        a: 'Monopoly',
        src: 'Monopoly (game)',
      },
      {
        q: 'In this word game, Q and Z are worth ten points in English',
        a: 'Scrabble',
        src: 'Scrabble',
      },
      {
        q: 'Black moves first in this ancient game of stones, played on a 19 by 19 grid',
        a: 'Go',
        alt: ['baduk', 'weiqi'],
        src: 'Go (game)',
      },
      {
        q: 'In backgammon, this cube raises the stakes',
        a: 'Doubling cube',
        alt: ['doubling die'],
        src: 'Backgammon',
      },
      {
        q: 'A standard domino set, from double blank to double six, has this many tiles',
        a: 'Twenty-eight',
        alt: ['28', 'twenty eight'],
        src: 'Dominoes',
      },
    ],
  },
  {
    name: 'Dinosaurs',
    clues: [
      {
        q: 'The two-word name of the “king” of the “tyrant lizards”',
        a: 'Tyrannosaurus rex',
        alt: ['T. rex', 'T rex', 'Tyrannosaurus'],
        src: 'Tyrannosaurus',
      },
      { q: 'Its name means “three-horned face”', a: 'Triceratops', src: 'Triceratops' },
      {
        q: 'This plant eater had kite-shaped plates along its back and two pairs of spikes on its tail',
        a: 'Stegosaurus',
        src: 'Stegosaurus',
      },
      {
        q: 'Living animals that are descended from dinosaurs',
        a: 'Birds',
        alt: ['bird'],
        src: 'Dinosaur',
      },
      {
        q: 'Feathered Archaeopteryx fossils were found in this country',
        a: 'Germany',
        src: 'Archaeopteryx',
      },
    ],
  },
  {
    name: 'On the Bookshelf',
    clues: [
      {
        q: 'Mary Shelley wrote this novel about a scientist and his creature',
        a: 'Frankenstein',
        src: 'Frankenstein',
      },
      {
        q: 'Captain Ahab hunts a white whale in this novel',
        a: 'Moby-Dick',
        alt: ['Moby Dick'],
        src: 'Moby-Dick',
      },
      {
        q: 'Mr. Darcy and Elizabeth Bennet meet in this novel',
        a: 'Pride and Prejudice',
        src: 'Pride and Prejudice',
      },
      {
        q: 'In this novel by Jules Verne, Phileas Fogg makes a bet',
        a: 'Around the World in Eighty Days',
        alt: ['Around the World in 80 Days'],
        src: 'Around the World in Eighty Days',
      },
      { q: 'Don Quixote’s squire', a: 'Sancho Panza', alt: ['Sancho'], src: 'Sancho Panza' },
    ],
  },
  {
    name: 'Trees',
    clues: [
      { q: 'Acorns grow on this tree', a: 'Oak', alt: ['oak tree'], src: 'Oak' },
      {
        q: 'Pandas mostly eat this, a grass that can grow as tall as a tree',
        a: 'Bamboo',
        src: 'Bamboo',
      },
      {
        q: 'Counting these in a trunk tells you a tree’s age',
        a: 'Rings',
        alt: ['tree rings', 'growth rings', 'annual rings'],
        src: 'Dendrochronology',
      },
      {
        q: 'Maple syrup is made from this liquid',
        a: 'Sap',
        alt: ['maple sap'],
        src: 'Maple syrup',
      },
      {
        q: 'This tree with fan-shaped leaves is the last living species of its order',
        a: 'Ginkgo',
        alt: ['ginkgo biloba', 'gingko', 'maidenhair tree'],
        src: 'Ginkgo biloba',
      },
    ],
  },
  {
    name: 'Cities by Nickname',
    clues: [
      { q: 'The Big Apple', a: 'New York', alt: ['New York City', 'NYC'], src: 'Big Apple' },
      { q: 'The Windy City', a: 'Chicago', src: 'Windy City' },
      { q: 'The Eternal City', a: 'Rome', src: 'Rome' },
      { q: 'This Italian city of canals is called “La Serenissima”', a: 'Venice', src: 'Venice' },
      {
        q: 'This Czech capital is called the City of a Hundred Spires',
        a: 'Prague',
        src: 'Prague',
      },
    ],
  },
  {
    name: 'On the Court and Field',
    clues: [
      { q: 'The sport played at Wimbledon', a: 'Tennis', src: 'Wimbledon Championships' },
      { q: 'The Olympic flag has this many rings', a: 'Five', alt: ['5'], src: 'Olympic symbols' },
      {
        q: 'Players on the field for one soccer team',
        a: 'Eleven',
        alt: ['11'],
        src: 'Association football',
      },
      { q: 'James Naismith invented this game in 1891', a: 'Basketball', src: 'Basketball' },
      { q: 'In golf, one stroke under par', a: 'Birdie', src: 'Par (score)' },
    ],
  },
  {
    name: 'Composers',
    clues: [
      {
        q: 'He went on composing as he grew deaf, and wrote “Für Elise”',
        a: 'Ludwig van Beethoven',
        alt: ['Beethoven'],
        src: 'Ludwig van Beethoven',
      },
      {
        q: 'He wrote the ballets “Swan Lake” and “The Nutcracker”',
        a: 'Pyotr Ilyich Tchaikovsky',
        alt: ['Tchaikovsky', 'Chaikovsky'],
        src: 'Pyotr Ilyich Tchaikovsky',
      },
      {
        q: 'He wrote “The Four Seasons”',
        a: 'Antonio Vivaldi',
        alt: ['Vivaldi'],
        src: 'The Four Seasons (Vivaldi)',
      },
      {
        q: 'He wrote the opera “The Magic Flute” in the last year of his life',
        a: 'Wolfgang Amadeus Mozart',
        alt: ['Mozart'],
        src: 'The Magic Flute',
      },
      {
        q: 'This Pole wrote mostly for solo piano, including nocturnes and mazurkas',
        a: 'Frédéric Chopin',
        alt: ['Chopin'],
        src: 'Frédéric Chopin',
      },
    ],
  },
  {
    name: 'Small Creatures',
    clues: [
      { q: 'A spider has this many legs', a: 'Eight', alt: ['8'], src: 'Spider' },
      { q: 'A caterpillar turns into a moth or one of these', a: 'Butterfly', src: 'Caterpillar' },
      {
        q: 'A ladybug is this kind of insect',
        a: 'Beetle',
        alt: ['a beetle'],
        src: 'Coccinellidae',
      },
      {
        q: 'Bees do this to show each other where flowers are',
        a: 'Dance',
        alt: ['waggle dance', 'dancing'],
        src: 'Waggle dance',
      },
      {
        q: 'The silkworm eats the leaves of this plant',
        a: 'Mulberry',
        alt: ['white mulberry', 'mulberry tree'],
        src: 'Bombyx mori',
      },
    ],
  },
  {
    name: 'Rulers',
    clues: [
      {
        q: 'This French emperor lost the Battle of Waterloo',
        a: 'Napoleon',
        alt: ['Napoleon Bonaparte', 'Bonaparte'],
        src: 'Napoleon',
      },
      {
        q: 'This English king had six wives',
        a: 'Henry VIII',
        alt: ['Henry the Eighth', 'Henry 8'],
        src: 'Henry VIII',
      },
      {
        q: 'She was the last active ruler of the Ptolemaic Kingdom of Egypt',
        a: 'Cleopatra',
        src: 'Cleopatra',
      },
      {
        q: 'This Mongol leader founded the largest land empire in history',
        a: 'Genghis Khan',
        alt: ['Chinggis Khan', 'Genghis'],
        src: 'Genghis Khan',
      },
      {
        q: 'Empress of Russia from 1762, she took power from her own husband',
        a: 'Catherine the Great',
        alt: ['Catherine II', 'Catherine'],
        src: 'Catherine the Great',
      },
    ],
  },
  {
    name: 'Hidden Birds',
    clues: [
      { q: 'A bird, a fruit, or a person from New Zealand', a: 'Kiwi', src: 'Kiwi (bird)' },
      {
        q: 'This chess piece shares its name with a black bird of the crow family',
        a: 'Rook',
        src: 'Rook (bird)',
      },
      {
        q: 'A machine that lifts loads on building sites, or a tall wading bird',
        a: 'Crane',
        src: 'Crane (bird)',
      },
      {
        q: 'A verb that means to gulp, or a fork-tailed bird that spends the winter far south',
        a: 'Swallow',
        src: 'Barn swallow',
      },
      {
        q: 'To sell things by calling out in the street, or a bird of prey',
        a: 'Hawk',
        src: 'Hawker (trade)',
      },
    ],
  },
  {
    name: 'Gemstones',
    clues: [
      { q: 'A gem and the hardest natural material', a: 'Diamond', src: 'Diamond' },
      { q: 'This gem is made inside an oyster', a: 'Pearl', src: 'Pearl' },
      { q: 'Fossilized tree resin', a: 'Amber', src: 'Amber' },
      { q: 'This purple stone is a kind of quartz', a: 'Amethyst', src: 'Amethyst' },
      { q: 'Rubies and sapphires are both this mineral', a: 'Corundum', src: 'Corundum' },
    ],
  },
  {
    name: 'Record Books',
    clues: [
      { q: 'The largest country by area', a: 'Russia', src: 'Russia' },
      { q: 'The largest ocean', a: 'Pacific', alt: ['Pacific Ocean'], src: 'Pacific Ocean' },
      { q: 'The largest hot desert', a: 'Sahara', alt: ['Sahara Desert'], src: 'Sahara' },
      {
        q: 'The smallest country in the world',
        a: 'Vatican City',
        alt: ['the Vatican', 'Vatican'],
        src: 'Vatican City',
      },
      {
        q: 'The deepest lake in the world, in Siberia',
        a: 'Lake Baikal',
        alt: ['Baikal'],
        src: 'Lake Baikal',
      },
    ],
  },
  {
    name: 'At the Theater',
    clues: [
      {
        q: 'Broadway is in this city',
        a: 'New York',
        alt: ['New York City', 'NYC'],
        src: 'Broadway theatre',
      },
      {
        q: 'Actors who say “break a leg” wish each other this',
        a: 'Good luck',
        alt: ['luck'],
        src: 'Break a leg',
      },
      {
        q: 'This musical is set in a Paris opera house with a masked man beneath it',
        a: 'The Phantom of the Opera',
        alt: ['Phantom of the Opera', 'Phantom'],
        src: 'The Phantom of the Opera (1986 musical)',
      },
      {
        q: 'Shakespeare’s plays were staged at this open-air London playhouse, first built in 1599',
        a: 'The Globe',
        alt: ['Globe', 'Globe Theatre', 'Globe Theater'],
        src: 'Globe Theatre',
      },
      { q: 'Japanese theater with bold makeup and all-male casts', a: 'Kabuki', src: 'Kabuki' },
    ],
  },
  {
    name: 'Science Names',
    clues: [
      {
        q: 'He is said to have worked out gravity after seeing an apple fall',
        a: 'Isaac Newton',
        alt: ['Newton'],
        src: 'Isaac Newton',
      },
      {
        q: 'He published the theory of general relativity',
        a: 'Albert Einstein',
        alt: ['Einstein'],
        src: 'General relativity',
      },
      {
        q: 'She won Nobel Prizes in both physics and chemistry',
        a: 'Marie Curie',
        alt: ['Curie'],
        src: 'Marie Curie',
      },
      {
        q: 'In 1928 he noticed that a mold killed bacteria, and found penicillin',
        a: 'Alexander Fleming',
        alt: ['Fleming'],
        src: 'Alexander Fleming',
      },
      {
        q: 'Her notes hold what is often called the first published computer program',
        a: 'Ada Lovelace',
        alt: ['Lovelace'],
        src: 'Ada Lovelace',
      },
    ],
  },
  {
    name: 'Cheese Board',
    clues: [
      {
        q: 'Everyone dips into one pot of melted cheese and wine in this Swiss dish',
        a: 'Fondue',
        alt: ['cheese fondue'],
        src: 'Fondue',
      },
      { q: 'This white cheese in brine goes in a Greek salad', a: 'Feta', src: 'Feta' },
      {
        q: 'Water buffalo milk makes the “di bufala” kind of this Italian cheese',
        a: 'Mozzarella',
        src: 'Mozzarella',
      },
      {
        q: 'The English village that gave its name to one of the world’s most popular cheeses',
        a: 'Cheddar',
        src: 'Cheddar cheese',
      },
      {
        q: 'Blue cheese from sheep’s milk, aged in caves in the south of France',
        a: 'Roquefort',
        src: 'Roquefort',
      },
    ],
  },
  {
    name: 'Myths of the North',
    clues: [
      { q: 'This god swings a hammer called Mjölnir', a: 'Thor', src: 'Mjölnir' },
      { q: 'Chief of the Norse gods, he gave up an eye for wisdom', a: 'Odin', src: 'Odin' },
      {
        q: 'The hall where Odin gathers warriors fallen in battle',
        a: 'Valhalla',
        src: 'Valhalla',
      },
      {
        q: 'The battle and disasters that destroy the world in Norse myth',
        a: 'Ragnarök',
        alt: ['Ragnarok'],
        src: 'Ragnarök',
      },
      {
        q: 'This squirrel runs up and down the world tree with messages',
        a: 'Ratatoskr',
        alt: ['Ratatosk'],
        src: 'Ratatoskr',
      },
    ],
  },
  {
    name: 'Clothes Line',
    clues: [
      { q: 'A Scottish man may wear this pleated skirt', a: 'Kilt', src: 'Kilt' },
      {
        q: 'This Japanese robe, whose name means “thing to wear”, is tied with an obi',
        a: 'Kimono',
        src: 'Kimono',
      },
      {
        q: 'Cashmere comes from this animal',
        a: 'Goat',
        alt: ['goats', 'cashmere goat'],
        src: 'Cashmere wool',
      },
      { q: 'Linen is made from this plant', a: 'Flax', src: 'Linen' },
      { q: 'Denim’s name comes from this French city', a: 'Nîmes', alt: ['Nimes'], src: 'Denim' },
    ],
  },
  {
    name: 'Bridges and Walls',
    clues: [
      {
        q: 'This long orange-red bridge crosses the mouth of San Francisco Bay',
        a: 'Golden Gate Bridge',
        alt: ['Golden Gate'],
        src: 'Golden Gate Bridge',
      },
      {
        q: 'The wall that split a German city from 1961 to 1989',
        a: 'Berlin Wall',
        src: 'Berlin Wall',
      },
      {
        q: 'A Roman emperor’s wall across northern England',
        a: 'Hadrian’s Wall',
        alt: ['Hadrians Wall'],
        src: "Hadrian's Wall",
      },
      {
        q: 'The Ponte Vecchio crosses the Arno in this city',
        a: 'Florence',
        alt: ['Firenze'],
        src: 'Ponte Vecchio',
      },
      {
        q: 'This Venetian bridge led prisoners from the Doge’s Palace to the prison',
        a: 'Bridge of Sighs',
        src: 'Bridge of Sighs',
      },
    ],
  },
];

export const FINALS: (Clue & { cat: string })[] = [
  {
    cat: 'Words',
    q: 'This phrase for a last performance comes from an old belief about a bird that sings just before it dies',
    a: 'Swan song',
    alt: ['swansong'],
    src: 'Swan song',
  },
  {
    cat: 'Countries',
    q: 'This kingdom in the mountains is surrounded on every side by South Africa',
    a: 'Lesotho',
    src: 'Lesotho',
  },
  {
    cat: 'History',
    q: 'In 1666 it burned much of London, starting at a bakery on this lane',
    a: 'Pudding Lane',
    src: 'Great Fire of London',
  },
  {
    cat: 'Science',
    q: 'The planet found in 1846 because of mathematics, close to where it had been predicted',
    a: 'Neptune',
    src: 'Neptune',
  },
  {
    cat: 'Literature',
    q: 'The fictional detective at 221B Baker Street',
    a: 'Sherlock Holmes',
    alt: ['Holmes'],
    src: 'Sherlock Holmes',
  },
  {
    cat: 'Birds',
    q: 'Extinct since the 1600s, this flightless relative of pigeons lived only on Mauritius',
    a: 'Dodo',
    src: 'Dodo',
  },
  {
    cat: 'Geography',
    q: 'The only country that lies on both sides of the Bosporus',
    a: 'Turkey',
    alt: ['Türkiye', 'Turkiye'],
    src: 'Bosporus',
  },
  {
    cat: 'Art',
    q: 'The Spanish painter of “Guernica”',
    a: 'Pablo Picasso',
    alt: ['Picasso'],
    src: 'Guernica (Picasso)',
  },
  {
    cat: 'Music',
    q: 'This composer’s Ninth Symphony gave the European Union its anthem',
    a: 'Ludwig van Beethoven',
    alt: ['Beethoven'],
    src: 'Anthem of Europe',
  },
  { cat: 'Animals', q: 'The only mammals that can truly fly', a: 'Bats', alt: ['bat'], src: 'Bat' },
  {
    cat: 'Food',
    q: 'Vanilla comes from the pods of this kind of flower',
    a: 'Orchid',
    alt: ['orchids'],
    src: 'Vanilla',
  },
  {
    cat: 'Oceans',
    q: 'The ship found adrift with nobody aboard in 1872',
    a: 'Mary Celeste',
    alt: ['Marie Celeste'],
    src: 'Mary Celeste',
  },
  {
    cat: 'Language',
    q: 'The language that gave English the word “algebra”',
    a: 'Arabic',
    src: 'Algebra',
  },
  {
    cat: 'Explorers',
    q: 'His expedition was the first to sail around the world, though he died on the way',
    a: 'Ferdinand Magellan',
    alt: ['Magellan'],
    src: 'Ferdinand Magellan',
  },
  {
    cat: 'Inventors',
    q: 'This film star of the 1940s helped invent a radio system that hops between frequencies',
    a: 'Hedy Lamarr',
    alt: ['Lamarr'],
    src: 'Hedy Lamarr',
  },
  {
    cat: 'Kings and queens',
    q: 'The British queen who reigned longest before Elizabeth II',
    a: 'Queen Victoria',
    alt: ['Victoria'],
    src: 'Queen Victoria',
  },
];
