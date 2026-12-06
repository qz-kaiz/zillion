import { type QuestionSpec } from '../spec';

const g = 'wordplay' as const;

export const wordplay: QuestionSpec[] = [
  ...['day', 'light', 'cake', 'bear'].map((w): QuestionSpec => ({
    id: `wordplay-rhymes-with-${w}`, genre: g, prompt: `Name a word that rhymes with "${w}".`, popularity: 'frequency',
    datamuse: { query: `rel_rhy=${w}`, minFrequency: 0.5 },
    notes: 'Single words only; Datamuse frequency per million words.',
  })),
  {
    id: 'wordplay-starts-with-qu', genre: g, prompt: 'Name a word that starts with "qu".', popularity: 'frequency',
    datamuse: { query: 'sp=qu*', minFrequency: 1 },
  },
  {
    id: 'wordplay-ends-with-ock', genre: g, prompt: 'Name a word that ends with "ock".', popularity: 'frequency',
    datamuse: { query: 'sp=*ock', minFrequency: 0.3 },
  },
  {
    id: 'wordplay-contains-zz', genre: g, prompt: 'Name a word with "zz" in it.', popularity: 'frequency',
    datamuse: { query: 'sp=*zz*', minFrequency: 0.1 },
  },
  {
    id: 'wordplay-ends-with-ful', genre: g, prompt: 'Name a word that ends with "-ful".', popularity: 'frequency',
    datamuse: { query: 'sp=*ful', minFrequency: 0.3 },
  },
  {
    id: 'wordplay-before-ball', genre: g, prompt: 'Name a word that can come before "ball".', popularity: 'hand',
    answers: [
      'Basket|basketball#6', 'Foot|football#6', 'Base|baseball#6', 'Soft|softball#4', 'Volley|volleyball#5', 'Snow|snowball#5', 'Eye|eyeball#4', 'Meat|meatball#4',
      'Dodge|dodgeball#4', 'Hand|handball#3', 'Fire|fireball#3', 'Pin|pinball#3', 'Gum|gumball#3', 'Paint|paintball#3', 'Kick|kickball#3', 'Beach|beach ball#3',
      'Bowling|bowling ball#3', 'Golf|golf ball#3', 'Tennis|tennis ball#3', 'Cotton|cotton ball#2', 'Disco|disco ball#2', 'Pickle|pickleball#3', 'Hair|hairball#2',
      'Odd|oddball#2', 'Screw|screwball#2', 'Curve|curveball#2', 'Fast|fastball#2', 'Butter|butterball#1', 'Moth|mothball#1', 'Puff|puffball#1', 'Masquerade|masquerade ball#1',
      'Wrecking|wrecking ball#2', 'Crystal|crystal ball#2', 'Rice|rice ball#2', 'Stress|stress ball#2', 'Cannon|cannonball#2', 'Dragon|dragon ball#2', 'Poke|Pokeball|Poké Ball#3',
      'Fur|furball#1', 'Spit|spitball#1', 'Air|airball#1', 'High|highball#1', 'Low|lowball#1', 'Hard|hardball#1', 'Cheese|cheese ball#1', 'Matzo|matzo ball#1', 'Bocce|bocce ball#1',
    ],
  },
  ...Object.entries({
    sun: ['Sunflower#6', 'Sunshine#6', 'Sunset#5', 'Sunrise#5', 'Sunglasses#5', 'Sunburn#5', 'Sunscreen#5', 'Sunday#4', 'Sundae#3', 'Sunlight#4', 'Sunbathe|sunbathing#3',
      'Sunbeam#3', 'Sundial#3', 'Sunroof#3', 'Sunspot#2', 'Sunstroke#2', 'Suntan#3', 'Sunblock#3', 'Sundown#2', 'Sunfish#1', 'Sunlit#1', 'Sunhat|sun hat#2', 'Sundress#2',
      'Sunrays|sun rays#1', 'Sunporch#1', 'Sunroom#2', 'Sunlamp#1', 'Sunbird#1', 'Sunbelt#1', 'Sunflower seeds#1'],
    fire: ['Firefighter#6', 'Fireworks|firework#6', 'Fireplace#5', 'Firetruck|fire truck#5', 'Firefly|fireflies#5', 'Fireman#5', 'Firewood#4', 'Firecracker#4', 'Firehouse#3',
      'Fireball#4', 'Firewall#3', 'Fireproof#3', 'Firepit|fire pit#3', 'Fireside#2', 'Fire alarm#3', 'Fire drill#2', 'Fire hydrant|hydrant#3', 'Firearm#2', 'Firestorm#2',
      'Fireboat#1', 'Firebird#1', 'Firebrand#1', 'Firelight#1', 'Fire escape#2', 'Fire ant#2', 'Firestarter#1', 'Fireside chat#1', 'Fire station#2', 'Fire extinguisher#2', 'Fireflower|fire flower#1'],
  }).map(([w, answers]): QuestionSpec => ({
    id: `wordplay-compound-${w}`, genre: g, prompt: `Name a compound word or phrase that starts with "${w}".`, popularity: 'hand', answers,
  })),
  {
    id: 'wordplay-three-letter-animal', genre: g, prompt: 'Name an animal with a three-letter name.', popularity: 'hand',
    answers: ['Cat#6', 'Dog#6', 'Cow#5', 'Pig#5', 'Rat#5', 'Bat#4', 'Ant#4', 'Fox#4', 'Owl#4', 'Bee#4', 'Hen#3', 'Elk#3', 'Emu#3', 'Yak#3', 'Ape#3', 'Gnu#2',
      'Eel#3', 'Ram#3', 'Ewe#2', 'Doe#2', 'Cod#2', 'Fly#3', 'Hog#2', 'Kid#1', 'Kit#1', 'Pug#2', 'Ass#1', 'Boa#2', 'Asp#1', 'Jay#2', 'Koi#2', 'Cub#1', 'Pup#1',
      'Roo#1', 'Tit#1', 'Auk#1', 'Gar#1', 'Bug#1'],
  },
  {
    id: 'wordplay-synonym-happy', genre: g, prompt: 'Name a synonym for "happy".', popularity: 'frequency',
    answers: ['Glad', 'Joyful', 'Cheerful', 'Content', 'Delighted', 'Pleased', 'Elated', 'Ecstatic', 'Jolly', 'Merry', 'Thrilled', 'Overjoyed', 'Blissful',
      'Upbeat', 'Joyous', 'Gleeful', 'Jovial', 'Chipper', 'Sunny', 'Satisfied', 'Excited', 'Euphoric', 'Giddy', 'Buoyant', 'Lighthearted', 'Carefree', 'Grateful',
      'Stoked', 'Chuffed', 'Jubilant', 'Exuberant', 'Ebullient', 'Positive', 'Optimistic', 'Smiling', 'Fine', 'Good', 'Great'],
  },
  {
    id: 'wordplay-synonym-big', genre: g, prompt: 'Name a synonym for "big".', popularity: 'frequency',
    answers: ['Large', 'Huge', 'Giant', 'Enormous', 'Massive', 'Gigantic', 'Immense', 'Colossal', 'Vast', 'Great', 'Tall', 'Jumbo', 'Mammoth', 'Monumental',
      'Titanic', 'Tremendous', 'Hefty', 'Bulky', 'Substantial', 'Sizable', 'Hulking', 'Mega', 'Humongous', 'Ginormous', 'Monstrous', 'Mighty', 'Grand', 'Extensive',
      'Considerable', 'Oversized', 'Whopping', 'Astronomical', 'Gargantuan', 'Brobdingnagian', 'Wide', 'Thick', 'Fat'],
  },
  {
    id: 'wordplay-palindrome', genre: g, prompt: 'Name a word that is a palindrome (spelled the same backwards).', popularity: 'frequency',
    answers: ['Racecar|race car', 'Level', 'Kayak', 'Mom', 'Dad', 'Noon', 'Radar', 'Civic', 'Wow', 'Madam', 'Refer', 'Rotor', 'Stats', 'Tenet', 'Pop', 'Peep',
      'Deed', 'Eye', 'Ewe', 'Gag', 'Nun', 'Bob', 'Anna', 'Hannah', 'Otto', 'Solos', 'Sagas', 'Redder', 'Repaper', 'Reviver', 'Rotator', 'Minim', 'Kook', 'Toot',
      'Tot', 'Did', 'Sees', 'Pip', 'Pup', 'Bib', 'Boob', 'Tut', 'Ere', 'Huh', 'Mum', 'Nan', 'Sis', 'Pap', 'Aha', 'Malayalam'],
  },
  {
    id: 'wordplay-food-starting-with-p', genre: g, prompt: 'Name a food that starts with the letter P.', popularity: 'hand',
    answers: ['Pizza#6', 'Pasta#5', 'Pancake|pancakes#5', 'Pineapple#5', 'Potato|potatoes#5', 'Popcorn#5', 'Peach|peaches#4', 'Pear|pears#4', 'Pickle|pickles#4',
      'Pie#4', 'Pepperoni#4', 'Pretzel|pretzels#4', 'Pork#3', 'Peanut|peanuts#4', 'Peanut butter#3', 'Pepper|peppers#3', 'Plum|plums#3', 'Pumpkin#3', 'Pudding#3',
      'Poke|poké#4', 'Poi#3', 'Papaya#3', 'Passion fruit|passionfruit#2', 'Pomegranate#3', 'Pistachio|pistachios#2', 'Pecan|pecans#2', 'Peas|pea#3', 'Parsley#2',
      'Parmesan#2', 'Pita#2', 'Pho#3', 'Pad thai#3', 'Paella#2', 'Pierogi#2', 'Prosciutto#1', 'Panini#2', 'Pot pie#2', 'Pot sticker|potstickers#2', 'Pork chop|pork chops#2',
      'Pastrami#2', 'Pesto#2', 'Polenta#1', 'Pomelo#1', 'Persimmon#1', 'Parsnip#1', 'Plantain#1', 'Pupusa#1', 'Pozole#1', 'Pop-Tart|pop tarts#2', 'Pringles#2', 'Pastry#2', 'Praline#1', 'Prawn|prawns#1'],
  },
];
