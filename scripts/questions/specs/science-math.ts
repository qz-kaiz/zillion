import { type QuestionSpec } from '../spec';

const g = 'science-math' as const;

const numberWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function numberWord(n: number): string {
  if (n === 100) return 'one hundred';
  if (n < 20) return numberWords[n]!;
  return tens[Math.floor(n / 10)]! + (n % 10 ? ` ${numberWords[n % 10]}` : '');
}
/** Hand ratings for "a number between 1 and 100", from what people tend to pick. */
const favouriteNumbers: Record<number, number> = {
  7: 6, 3: 5, 37: 5, 42: 5, 69: 5, 13: 5, 50: 5, 100: 5, 1: 5, 77: 4, 99: 4, 17: 4, 23: 4, 73: 4, 10: 4,
  27: 4, 47: 4, 5: 4, 8: 4, 21: 4, 33: 4, 67: 4, 88: 4, 2: 3, 4: 3, 6: 3, 9: 3, 11: 3, 12: 3, 14: 3,
  15: 3, 16: 3, 18: 3, 19: 3, 22: 3, 24: 3, 25: 3, 29: 3, 31: 3, 43: 3, 57: 3, 66: 3, 75: 3, 87: 3, 98: 3,
};
const oneToHundred = Array.from({ length: 100 }, (_, i) => {
  const n = i + 1;
  return `${n}|${numberWord(n)}#${favouriteNumbers[n] ?? 2}`;
});

const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
const primeRatings: Record<number, number> = { 2: 5, 3: 5, 5: 5, 7: 6, 11: 5, 13: 5, 17: 4, 19: 4, 23: 4, 29: 3, 31: 3, 37: 3, 97: 3 };

const squares = Array.from({ length: 22 }, (_, i) => (i + 1) ** 2);
const squareRatings: Record<number, number> = { 1: 4, 4: 5, 9: 5, 16: 5, 25: 6, 36: 4, 49: 4, 64: 4, 81: 4, 100: 6, 121: 3, 144: 4, 169: 2, 196: 2, 225: 2, 256: 2, 400: 3 };

export const scienceMath: QuestionSpec[] = [
  {
    id: 'science-chemical-element', genre: g, prompt: 'Name a chemical element.', popularity: 'pageviews',
    wikidata: `SELECT ?item ?itemLabel ?article WHERE {
      ?item wdt:P31 wd:Q11344; wdt:P1086 ?n. FILTER(?n >= 1 && ?n <= 118)
      OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>. }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`,
    answers: ['Aluminium|Aluminum', 'Caesium|Cesium', 'Sulfur|Sulphur'],
  },
  {
    id: 'science-planet-or-moon', genre: g, prompt: 'Name a planet or moon in our solar system.', popularity: 'pageviews',
    answers: [
      'Mercury@Mercury (planet)', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
      'The Moon|Moon|Luna@Moon', 'Phobos@Phobos (moon)', 'Deimos@Deimos (moon)', 'Io@Io (moon)', 'Europa@Europa (moon)',
      'Ganymede@Ganymede (moon)', 'Callisto@Callisto (moon)', 'Titan@Titan (moon)', 'Enceladus', 'Mimas@Mimas (moon)',
      'Rhea@Rhea (moon)', 'Iapetus@Iapetus (moon)', 'Dione@Dione (moon)', 'Tethys@Tethys (moon)', 'Hyperion@Hyperion (moon)',
      'Miranda@Miranda (moon)', 'Titania@Titania (moon)', 'Oberon@Oberon (moon)', 'Ariel@Ariel (moon)', 'Umbriel',
      'Triton@Triton (moon)', 'Nereid@Nereid (moon)', 'Charon@Charon (moon)', 'Ceres@Ceres (dwarf planet)', 'Eris@Eris (dwarf planet)',
      'Makemake', 'Haumea', 'Amalthea@Amalthea (moon)', 'Proteus@Proteus (moon)', 'Pandora@Pandora (moon)', 'Puck@Puck (moon)',
    ],
    notes: 'Pluto and the dwarf planets count.',
  },
  {
    id: 'science-famous-scientist', genre: g, prompt: 'Name a famous scientist or inventor.', popularity: 'pageviews',
    answers: [
      'Albert Einstein|Einstein', 'Isaac Newton|Newton|Sir Isaac Newton', 'Marie Curie|Curie|Madame Curie', 'Thomas Edison|Edison',
      'Nikola Tesla|Tesla', 'Charles Darwin|Darwin', 'Galileo Galilei|Galileo', 'Stephen Hawking|Hawking', 'Leonardo da Vinci|da Vinci',
      'Benjamin Franklin|Ben Franklin', 'Alexander Graham Bell|Graham Bell', 'Louis Pasteur|Pasteur', 'Nicolaus Copernicus|Copernicus',
      'Johannes Kepler|Kepler', 'Gregor Mendel|Mendel', 'Michael Faraday|Faraday', 'James Watt', 'Alan Turing|Turing',
      'Ada Lovelace|Lovelace', 'Rosalind Franklin', 'Neil deGrasse Tyson|Neil Degrasse Tyson', 'Carl Sagan|Sagan', 'Richard Feynman|Feynman',
      'Niels Bohr|Bohr', 'Max Planck|Planck', 'Werner Heisenberg|Heisenberg', 'Erwin Schrödinger|Schrodinger|Schroedinger',
      'Dmitri Mendeleev|Mendeleev', 'J. Robert Oppenheimer|Oppenheimer|Robert Oppenheimer', 'Archimedes', 'Aristotle', 'Pythagoras',
      'Wright brothers|Wright Brothers|Orville Wright|Wilbur Wright', 'George Washington Carver', 'Jane Goodall|Goodall', 'Rachel Carson',
      'Alfred Nobel|Nobel', 'Guglielmo Marconi|Marconi', 'Robert Hooke|Hooke', 'Edwin Hubble|Hubble', 'Tim Berners-Lee|Tim Berners Lee',
      'Katherine Johnson', 'Elon Musk|Musk', 'Steve Jobs', 'Bill Nye', 'Antoine Lavoisier|Lavoisier', 'Ernest Rutherford|Rutherford',
      'James Clerk Maxwell|Maxwell', 'Alexander Fleming|Fleming', 'Jonas Salk|Salk', 'Sigmund Freud|Freud', 'Enrico Fermi|Fermi',
    ],
  },
  {
    id: 'science-bone', genre: g, prompt: 'Name a bone in the human body.', popularity: 'pageviews',
    answers: [
      'Femur|thigh bone', 'Tibia|shin bone|shinbone', 'Fibula', 'Humerus|funny bone', 'Radius@Radius (bone)', 'Ulna', 'Skull',
      'Cranium|Neurocranium@Neurocranium', 'Mandible|jawbone|jaw bone|jaw', 'Maxilla', 'Clavicle|collarbone|collar bone', 'Scapula|shoulder blade',
      'Sternum|breastbone', 'Rib|ribs', 'Vertebra|vertebrae|spine|backbone|vertebral column@Vertebra', 'Pelvis|hip bone|hip@Pelvis',
      'Patella|kneecap|knee cap', 'Coccyx|tailbone|tail bone', 'Sacrum', 'Carpal bones|carpals|carpal@Carpal bones',
      'Metacarpal bones|metacarpals|metacarpal@Metacarpal bones', 'Phalanx bone|phalanges|phalanx|finger bones@Phalanx bone',
      'Tarsal bones|tarsals|tarsal@Tarsus (skeleton)', 'Metatarsal bones|metatarsals|metatarsal@Metatarsal bones',
      'Calcaneus|heel bone', 'Talus bone|talus|ankle bone@Talus bone', 'Stapes|stirrup', 'Incus|anvil', 'Malleus|hammer',
      'Hyoid bone|hyoid', 'Zygomatic bone|cheekbone|cheek bone|zygomatic', 'Nasal bone|nose bone', 'Frontal bone|frontal',
      'Parietal bone|parietal', 'Temporal bone|temporal', 'Occipital bone|occipital', 'Sphenoid bone|sphenoid', 'Ethmoid bone|ethmoid',
      'Scaphoid bone|scaphoid', 'Atlas@Atlas (anatomy)', 'Axis@Axis (anatomy)', 'Ilium@Ilium (bone)', 'Ischium', 'Pubis@Pubis (bone)',
    ],
  },
  {
    id: 'science-organ', genre: g, prompt: 'Name an organ in the human body.', popularity: 'pageviews',
    answers: [
      'Heart', 'Brain', 'Lung|lungs', 'Liver', 'Kidney|kidneys', 'Stomach', 'Skin', 'Pancreas', 'Spleen',
      'Gallbladder|gall bladder', 'Small intestine|small intestines', 'Large intestine|large intestines|colon', 'Intestine|intestines|gut@Gastrointestinal tract',
      'Bladder|urinary bladder@Urinary bladder', 'Appendix|vermiform appendix@Appendix (anatomy)', 'Esophagus|oesophagus',
      'Thyroid|thyroid gland', 'Eye|eyes', 'Ear|ears', 'Tongue', 'Nose@Human nose', 'Uterus|womb', 'Ovary|ovaries', 'Testicle|testicles|testes|testis',
      'Prostate', 'Thymus', 'Adrenal gland|adrenal glands|adrenals', 'Pituitary gland|pituitary', 'Trachea|windpipe', 'Larynx|voice box',
      'Pharynx|throat', 'Rectum', 'Diaphragm@Thoracic diaphragm', 'Spinal cord', 'Tonsil|tonsils', 'Bone marrow',
      'Hypothalamus', 'Pineal gland', 'Salivary gland|salivary glands', 'Placenta', 'Mouth', 'Teeth|tooth@Human tooth',
    ],
  },
  {
    id: 'science-dinosaur', genre: g, prompt: 'Name a dinosaur.', popularity: 'pageviews',
    answers: [
      'Tyrannosaurus|T. rex|T rex|Trex|Tyrannosaurus rex', 'Triceratops', 'Velociraptor|raptor', 'Stegosaurus', 'Brachiosaurus',
      'Spinosaurus', 'Ankylosaurus', 'Diplodocus', 'Brontosaurus', 'Allosaurus', 'Parasaurolophus', 'Pachycephalosaurus', 'Iguanodon',
      'Apatosaurus', 'Giganotosaurus', 'Carnotaurus', 'Dilophosaurus', 'Gallimimus', 'Compsognathus', 'Utahraptor', 'Deinonychus',
      'Archaeopteryx', 'Argentinosaurus', 'Therizinosaurus', 'Baryonyx', 'Oviraptor', 'Maiasaura', 'Edmontosaurus', 'Megalosaurus',
      'Mosasaurus', 'Pteranodon', 'Plesiosaurus', 'Quetzalcoatlus', 'Coelophysis', 'Corythosaurus', 'Styracosaurus', 'Protoceratops',
      'Microraptor', 'Troodon', 'Albertosaurus', 'Ceratosaurus', 'Kentrosaurus', 'Amargasaurus', 'Sauropelta', 'Dreadnoughtus',
      'Mamenchisaurus', 'Herrerasaurus', 'Indominus rex|Indominus', 'Dimetrodon', 'Pachyrhinosaurus', 'Nodosaurus', 'Euoplocephalus',
    ],
    notes: 'Pterosaurs, marine reptiles and Dimetrodon count: most players think of them as dinosaurs. Indominus rex is from Jurassic World.',
  },
  {
    id: 'science-unit-of-measurement', genre: g, prompt: 'Name a unit of measurement.', popularity: 'pageviews',
    answers: [
      'Meter|metre|meters|metres@Metre', 'Centimeter|centimetre|cm@Centimetre', 'Millimeter|millimetre|mm@Millimetre', 'Kilometer|kilometre|km@Kilometre',
      'Inch|inches', 'Foot|feet|ft@Foot (unit)', 'Yard|yards@Yard', 'Mile|miles', 'Gram|grams|g@Gram', 'Kilogram|kilograms|kg|kilo', 'Pound|pounds|lb|lbs@Pound (mass)',
      'Ounce|ounces|oz', 'Ton|tons|tonne|tonnes@Ton', 'Liter|litre|liters|litres@Litre', 'Milliliter|millilitre|ml@Millilitre',
      'Gallon|gallons', 'Quart|quarts', 'Pint|pints', 'Cup|cups@Cup (unit)', 'Teaspoon|tsp', 'Tablespoon|tbsp', 'Second|seconds@Second',
      'Minute|minutes', 'Hour|hours', 'Day|days', 'Week|weeks', 'Year|years', 'Light-year|light year|lightyear', 'Celsius|degrees Celsius',
      'Fahrenheit|degrees Fahrenheit', 'Kelvin', 'Volt|volts', 'Watt|watts', 'Amp|ampere|amps@Ampere', 'Ohm|ohms', 'Joule|joules',
      'Newton|newtons@Newton (unit)', 'Calorie|calories', 'Hertz', 'Pascal|pascals@Pascal (unit)', 'Mole|moles@Mole (unit)', 'Decibel|decibels|dB',
      'Acre|acres', 'Hectare|hectares', 'Knot|knots@Knot (unit)', 'Horsepower', 'Byte|bytes', 'Bit|bits', 'Nautical mile|nautical miles',
    ],
  },
  {
    id: 'science-branch-of-science', genre: g, prompt: 'Name a branch of science.', popularity: 'pageviews',
    answers: [
      'Biology', 'Chemistry', 'Physics', 'Astronomy', 'Geology', 'Ecology', 'Zoology', 'Botany', 'Genetics', 'Psychology',
      'Neuroscience', 'Anatomy', 'Physiology', 'Microbiology', 'Biochemistry', 'Meteorology', 'Oceanography', 'Paleontology|palaeontology',
      'Astrophysics', 'Quantum mechanics|quantum physics', 'Thermodynamics', 'Organic chemistry', 'Earth science|earth sciences',
      'Environmental science', 'Marine biology', 'Entomology', 'Seismology', 'Volcanology|vulcanology', 'Immunology', 'Virology',
      'Anthropology', 'Archaeology|archeology', 'Sociology', 'Mycology', 'Ornithology', 'Herpetology', 'Ichthyology', 'Cosmology',
      'Pharmacology', 'Nuclear physics', 'Computer science', 'Mathematics|math|maths', 'Optics', 'Mechanics', 'Hydrology', 'Epidemiology',
    ],
  },
  {
    id: 'science-gas', genre: g, prompt: 'Name a gas.', popularity: 'pageviews',
    answers: [
      'Oxygen', 'Hydrogen', 'Nitrogen', 'Helium', 'Carbon dioxide|CO2', 'Carbon monoxide|CO', 'Methane', 'Neon', 'Argon',
      'Krypton', 'Xenon', 'Radon', 'Chlorine', 'Fluorine', 'Ozone', 'Ammonia', 'Propane', 'Butane', 'Water vapor|steam|water vapour',
      'Nitrous oxide|laughing gas', 'Hydrogen sulfide|hydrogen sulphide', 'Sulfur dioxide|sulphur dioxide', 'Ethylene', 'Acetylene',
      'Natural gas', 'Tear gas', 'Mustard gas', 'Sarin', 'Nitrogen dioxide', 'Ethane', 'Chlorofluorocarbon|CFC|CFCs|freon',
    ],
  },
  {
    id: 'science-rock-or-mineral', genre: g, prompt: 'Name a rock or mineral.', popularity: 'pageviews',
    answers: [
      'Granite', 'Basalt', 'Marble', 'Limestone', 'Sandstone', 'Obsidian', 'Pumice', 'Slate', 'Shale', 'Quartz', 'Diamond',
      'Gold', 'Silver', 'Copper', 'Iron', 'Coal', 'Graphite', 'Talc', 'Gypsum', 'Calcite', 'Feldspar', 'Mica', 'Fluorite',
      'Topaz', 'Corundum', 'Ruby', 'Sapphire', 'Emerald', 'Amethyst', 'Jade', 'Opal', 'Garnet', 'Turquoise', 'Pyrite|fool\'s gold',
      'Hematite', 'Magnetite', 'Halite|rock salt|salt', 'Gneiss', 'Schist', 'Chalk', 'Flint', 'Jasper', 'Onyx', 'Agate', 'Malachite',
      'Lapis lazuli', 'Olivine|peridot', 'Tourmaline', 'Asbestos', 'Bauxite', 'Conglomerate@Conglomerate (geology)', 'Lava rock|scoria@Scoria',
    ],
  },
  {
    id: 'science-constellation', genre: g, prompt: 'Name a constellation.', popularity: 'pageviews', wikiSuffix: ' (constellation)',
    answers: [
      'Orion', 'Ursa Major|Great Bear@Ursa Major', 'Ursa Minor|Little Bear@Ursa Minor', 'Big Dipper|the Big Dipper@Big Dipper',
      'Little Dipper@Little Dipper', 'Cassiopeia', 'Scorpius|Scorpio', 'Leo', 'Taurus', 'Gemini', 'Cancer', 'Virgo', 'Libra', 'Sagittarius',
      'Capricornus|Capricorn', 'Aquarius', 'Pisces', 'Aries', 'Draco', 'Cygnus', 'Lyra', 'Aquila', 'Pegasus', 'Andromeda',
      'Perseus', 'Hercules', 'Centaurus', 'Crux|Southern Cross', 'Canis Major', 'Canis Minor', 'Boötes|Bootes', 'Cepheus', 'Auriga',
      'Corona Borealis', 'Hydra', 'Lupus', 'Ophiuchus', 'Phoenix', 'Monoceros', 'Lepus', 'Columba', 'Delphinus', 'Sagitta', 'Vulpecula',
      'Carina', 'Vela', 'Puppis', 'Eridanus', 'Cetus', 'Triangulum', 'Lynx', 'Camelopardalis', 'Corvus', 'Crater', 'Pavo', 'Tucana',
    ],
    notes: 'Asterisms like the Big Dipper count.',
  },
  {
    id: 'science-weather', genre: g, prompt: 'Name a type of weather or natural disaster.', popularity: 'pageviews',
    answers: [
      'Rain', 'Snow', 'Hail', 'Sleet', 'Fog', 'Wind', 'Thunderstorm|thunder|storm', 'Lightning', 'Tornado|twister', 'Hurricane|typhoon|cyclone@Tropical cyclone',
      'Blizzard', 'Earthquake', 'Tsunami|tidal wave', 'Flood|flooding', 'Drought', 'Wildfire|forest fire|bushfire', 'Volcanic eruption|eruption|volcano',
      'Avalanche', 'Landslide|mudslide', 'Heat wave|heatwave', 'Monsoon', 'Sandstorm|dust storm@Dust storm', 'Ice storm', 'Drizzle',
      'Sunshine|sunny|sun', 'Cloud|clouds|cloudy', 'Rainbow', 'Frost', 'Dew', 'Smog', 'Waterspout', 'Sinkhole',  'Mist', 'Humidity',
    ],
  },
  {
    id: 'science-number-1-to-100', genre: g, prompt: 'Name a whole number between 1 and 100.', popularity: 'hand',
    answers: oneToHundred, notes: 'Mind-game prompt: rarity is everything.',
  },
  {
    id: 'science-prime-under-100', genre: g, prompt: 'Name a prime number under 100.', popularity: 'hand',
    answers: primes.map((p) => `${p}|${numberWord(p)}#${primeRatings[p] ?? 2}`),
  },
  {
    id: 'science-perfect-square-under-500', genre: g, prompt: 'Name a perfect square under 500.', popularity: 'hand',
    answers: squares.map((s) => `${s}${s <= 100 ? `|${numberWord(s)}` : ''}#${squareRatings[s] ?? 1}`),
  },
  {
    id: 'science-3d-shape', genre: g, prompt: 'Name a 3D shape.', popularity: 'hand',
    answers: [
      'Cube#6', 'Sphere|ball#5', 'Cone#5', 'Cylinder#5', 'Pyramid|square pyramid#5', 'Prism|triangular prism|rectangular prism#4',
      'Cuboid|rectangular box|box#3', 'Tetrahedron#3', 'Octahedron#2', 'Dodecahedron#2', 'Icosahedron#2', 'Torus|donut|doughnut#2',
      'Hemisphere#2', 'Ellipsoid|ovoid#1', 'Hexagonal prism#2', 'Pentagonal prism#1', 'Triangular pyramid#2', 'Frustum#1', 'Möbius strip|Mobius strip#1',
    ],
  },
];
