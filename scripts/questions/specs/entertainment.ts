import { template, type QuestionSpec } from '../spec';
import { sports } from './sports';

const g = 'entertainment' as const;

const gen1 = `Bulbasaur Ivysaur Venusaur Charmander Charmeleon Charizard Squirtle Wartortle Blastoise Caterpie Metapod Butterfree Weedle Kakuna
Beedrill Pidgey Pidgeotto Pidgeot Rattata Raticate Spearow Fearow Ekans Arbok Pikachu Raichu Sandshrew Sandslash Nidoran♀ Nidorina Nidoqueen
Nidoran♂ Nidorino Nidoking Clefairy Clefable Vulpix Ninetales Jigglypuff Wigglytuff Zubat Golbat Oddish Gloom Vileplume Paras Parasect Venonat
Venomoth Diglett Dugtrio Meowth Persian Psyduck Golduck Mankey Primeape Growlithe Arcanine Poliwag Poliwhirl Poliwrath Abra Kadabra Alakazam
Machop Machoke Machamp Bellsprout Weepinbell Victreebel Tentacool Tentacruel Geodude Graveler Golem Ponyta Rapidash Slowpoke Slowbro Magnemite
Magneton Farfetch'd Doduo Dodrio Seel Dewgong Grimer Muk Shellder Cloyster Gastly Haunter Gengar Onix Drowzee Hypno Krabby Kingler Voltorb
Electrode Exeggcute Exeggutor Cubone Marowak Hitmonlee Hitmonchan Lickitung Koffing Weezing Rhyhorn Rhydon Chansey Tangela Kangaskhan Horsea
Seadra Goldeen Seaking Staryu Starmie Mr.Mime Scyther Jynx Electabuzz Magmar Pinsir Tauros Magikarp Gyarados Lapras Ditto Eevee Vaporeon
Jolteon Flareon Porygon Omanyte Omastar Kabuto Kabutops Aerodactyl Snorlax Articuno Zapdos Moltres Dratini Dragonair Dragonite Mewtwo Mew`.split(/\s+/);
const later = `Lucario Greninja Togepi Umbreon Espeon Sylveon Leafeon Glaceon Mimikyu Gardevoir Lugia Ho-Oh Celebi Rayquaza Groudon Kyogre Blaziken
Sceptile Swampert Cyndaquil Totodile Chikorita Typhlosion Feraligatr Meganium Marill Wooper Pichu Cleffa Igglybuff Tyranitar Scizor Heracross
Steelix Ampharos Mareep Sudowoodo Lucario Piplup Turtwig Chimchar Infernape Garchomp Dialga Palkia Giratina Arceus Darkrai Riolu Snivy Tepig
Oshawott Zoroark Zorua Reshiram Zekrom Froakie Fennekin Chespin Rowlet Litten Popplio Incineroar Decidueye Primarina Grookey Scorbunny Sobble
Cinderace Zacian Zamazenta Eternatus Sprigatito Fuecoco Quaxly Koraidon Miraidon Wobbuffet Bidoof Shedinja Magearna Marshadow Wooloo Yamper`.split(/\s+/);
const pokemonRatings: Record<string, number> = {
  Pikachu: 6, Charizard: 5, Eevee: 5, Mewtwo: 5, Bulbasaur: 5, Squirtle: 5, Charmander: 5, Jigglypuff: 5, Snorlax: 5, Gengar: 5, Mew: 5,
  Psyduck: 4, Meowth: 4, Lucario: 4, Magikarp: 4, Gyarados: 4, Dragonite: 4, Blastoise: 4, Venusaur: 4, Ditto: 4, Greninja: 4, Raichu: 4,
  Togepi: 3, Umbreon: 3, Vaporeon: 3, Jolteon: 3, Flareon: 3, Sylveon: 3, Mimikyu: 3, Lapras: 3, Onix: 3, Cubone: 3, Vulpix: 3, Arcanine: 3,
  Rayquaza: 3, Lugia: 3, Gardevoir: 3, Piplup: 3, Rowlet: 3, Machamp: 3, Alakazam: 3, Articuno: 3, Zapdos: 3, Moltres: 3, Slowpoke: 3, Diglett: 3,
  Geodude: 3, Pidgey: 3, Rattata: 3, Caterpie: 3, Zubat: 3, Clefairy: 3, Wobbuffet: 3, Espeon: 3, Garchomp: 3, Scyther: 3,
};
const pokeAlias: Record<string, string> = {
  'Nidoran♀': 'Nidoran female|Nidoran F|Nidoran', 'Nidoran♂': 'Nidoran male|Nidoran M', "Farfetch'd": 'Farfetchd', 'Mr.Mime': 'Mr. Mime|Mr Mime', 'Ho-Oh': 'Ho Oh|Hooh',
};
const pokemon = [...new Set([...gen1, ...later])].map((p) => {
  const name = p === 'Mr.Mime' ? 'Mr. Mime' : p;
  const aliases = pokeAlias[p] ? `|${pokeAlias[p]}` : '';
  return `${name}${aliases}#${pokemonRatings[p] ?? 2}`;
});

export const entertainment: QuestionSpec[] = [
  ...sports,
  {
    id: 'entertainment-disney-pixar-movie', genre: g, prompt: 'Name a Disney or Pixar animated movie.', popularity: 'pageviews',
    answers: [
      'Snow White and the Seven Dwarfs|Snow White@Snow White and the Seven Dwarfs (1937 film)', 'Pinocchio@Pinocchio (1940 film)', 'Fantasia@Fantasia (1940 film)', 'Dumbo@Dumbo (1941 film)',
      'Bambi', 'Cinderella@Cinderella (1950 film)', 'Alice in Wonderland@Alice in Wonderland (1951 film)', 'Peter Pan@Peter Pan (1953 film)', 'Lady and the Tramp',
      'Sleeping Beauty@Sleeping Beauty (1959 film)', '101 Dalmatians|One Hundred and One Dalmatians@One Hundred and One Dalmatians', 'The Jungle Book|Jungle Book@The Jungle Book (1967 film)',
      'The Aristocats|Aristocats', 'Robin Hood@Robin Hood (1973 film)', 'The Little Mermaid|Little Mermaid@The Little Mermaid (1989 film)', 'Beauty and the Beast@Beauty and the Beast (1991 film)',
      'Aladdin@Aladdin (1992 Disney film)', 'The Lion King|Lion King@The Lion King', 'Pocahontas@Pocahontas (1995 film)', 'The Hunchback of Notre Dame|Hunchback of Notre Dame@The Hunchback of Notre Dame (1996 film)',
      'Hercules@Hercules (1997 film)', 'Mulan@Mulan (1998 film)', 'Tarzan@Tarzan (1999 film)', "The Emperor's New Groove|Emperors New Groove", 'Atlantis: The Lost Empire|Atlantis',
      'Lilo & Stitch|Lilo and Stitch@Lilo & Stitch', 'Treasure Planet', 'Brother Bear', 'Chicken Little@Chicken Little (2005 film)', 'Meet the Robinsons', 'Bolt@Bolt (2008 film)',
      'The Princess and the Frog|Princess and the Frog', 'Tangled', 'Winnie the Pooh@Winnie the Pooh (2011 film)', 'Wreck-It Ralph|Wreck It Ralph', 'Frozen@Frozen (2013 film)',
      'Big Hero 6@Big Hero 6 (film)', 'Zootopia', 'Moana@Moana (2016 film)', 'Ralph Breaks the Internet', 'Frozen II|Frozen 2', 'Raya and the Last Dragon', 'Encanto',
      'Strange World@Strange World (film)', 'Wish@Wish (film)', 'Moana 2', 'Zootopia 2', 'Toy Story', 'Toy Story 2', 'Toy Story 3', 'Toy Story 4', "A Bug's Life|A Bugs Life",
      'Monsters, Inc.|Monsters Inc', 'Monsters University', 'Finding Nemo', 'Finding Dory', 'The Incredibles|Incredibles', 'Incredibles 2', 'Cars@Cars (film)', 'Cars 2', 'Cars 3',
      'Ratatouille@Ratatouille (film)', 'WALL-E|Wall-E|Walle', 'Up@Up (2009 film)', 'Brave@Brave (2012 film)', 'Inside Out@Inside Out (2015 film)', 'Inside Out 2',
      'The Good Dinosaur|Good Dinosaur', 'Coco@Coco (2017 film)', 'Onward@Onward (film)', 'Soul@Soul (2020 film)', 'Luca@Luca (2021 film)', 'Turning Red', 'Lightyear@Lightyear (film)',
      'Elemental@Elemental (2023 film)', 'Elio@Elio (film)', 'Hoppers@Hoppers (film)',
    ],
  },
  ...template({ genre: g, popularity: 'hand' }, 'entertainment-song-by', (a) => `Name a song by ${a}.`, {
    'Taylor Swift': ['Shake It Off#6', 'Love Story#5', 'Blank Space#5', 'Anti-Hero|Antihero#5', 'You Belong with Me|You Belong With Me#5', 'Cruel Summer#5',
      'We Are Never Ever Getting Back Together#4', 'Bad Blood#4', 'Look What You Made Me Do#4', 'Style#4', 'All Too Well#4', 'Cardigan#4', 'Lover#4', 'Delicate#3',
      'Wildest Dreams#4', 'Enchanted#3', 'Our Song#3', 'Teardrops on My Guitar#3', 'Mine#2', 'I Knew You Were Trouble#4', '22#3', 'Red#3', 'Fifteen#2',
      'White Horse#2', 'Mean#2', 'Back to December#2', 'Willow#3', 'Exile#2', 'Betty#2', 'August#3', 'Karma#3', 'Lavender Haze#3', 'Fortnight#3',
      'Down Bad#2', 'Getaway Car#3', 'Gorgeous#2', 'ME!|Me#3', 'You Need to Calm Down#3', 'Paper Rings#2', 'Champagne Problems#2', 'Is It Over Now?|Is It Over Now#2',
      'The Fate of Ophelia#4', 'Opalite#2', 'Father Figure#2', 'Wood#2', 'Elizabeth Taylor#2', 'Mastermind#2', 'Snow on the Beach#2', 'Bejeweled#2', 'Tim McGraw#2', 'Out of the Woods#2'],
    'Bruno Mars': ['Uptown Funk#6', 'Just the Way You Are#5', '24K Magic#5', 'Grenade#5', 'Locked Out of Heaven#5', 'When I Was Your Man#5', 'Treasure#4',
      'That\'s What I Like|Thats What I Like#4', 'Marry You#4', 'The Lazy Song|Lazy Song#4', 'Die with a Smile|Die With A Smile#5', 'APT.|APT#5', 'Leave the Door Open#4',
      'Finesse#3', 'Versace on the Floor#3', 'Talking to the Moon#4', 'It Will Rain#3', 'Count on Me#3', 'Runaway Baby#3', 'Gorilla#2', 'Young Girls#2', 'Chunky#2',
      'Calling All My Lovelies#2', 'Smokin Out the Window#3', 'Skate#2', 'Nothin\' on You|Nothin on You#3', 'Billionaire#3', 'Liquor Store Blues#1', 'Moonshine#1', 'Too Good to Say Goodbye#2'],
    Drake: ["God's Plan|Gods Plan#6", 'Hotline Bling#5', 'One Dance#5', 'In My Feelings|Kiki#5', 'Started from the Bottom|Started From The Bottom#5', 'Nice for What#4',
      'Passionfruit#4', 'Hold On, We\'re Going Home|Hold On Were Going Home#4', 'Best I Ever Had#4', 'Marvins Room|Marvin\'s Room#4', 'Take Care#3', 'Headlines#3',
      'Nonstop#3', 'Toosie Slide#3', 'Rich Flex#3', 'Jimmy Cooks#3', 'Laugh Now Cry Later#3', 'Way 2 Sexy#3', 'Hotline#1', 'Fake Love#3', 'Controlla#2', 'Work#3',
      'Sicko Mode#4', 'Family Matters#3', 'Push Ups#3', 'First Person Shooter#3', 'Search & Rescue|Search and Rescue#2', 'Over#2', 'Forever#3', 'Energy#2',
      'Know Yourself#3', 'Back to Back#3', 'Hold On#1', 'Teenage Fever#2', 'Wants and Needs#2', 'Life Is Good#2', 'Money in the Grave#2', 'Massive#2', 'Slime You Out#2', 'Nokia#3'],
  }),
  {
    id: 'entertainment-marvel-hero', genre: g, prompt: 'Name a Marvel superhero.', popularity: 'pageviews',
    answers: [
      'Spider-Man|Spiderman|Spider Man|Peter Parker', 'Iron Man|Ironman|Tony Stark', 'Captain America|Cap|Steve Rogers', 'Thor@Thor (Marvel Comics)', 'Hulk|The Hulk|Bruce Banner@Hulk',
      'Black Widow|Natasha Romanoff@Black Widow (Natasha Romanova)', 'Hawkeye|Clint Barton@Clint Barton', 'Black Panther|T\'Challa@Black Panther (character)', 'Doctor Strange|Dr Strange|Dr. Strange',
      'Wolverine|Logan@Wolverine (character)', 'Deadpool', 'Ant-Man|Antman|Scott Lang@Scott Lang', 'Wasp@Wasp (character)', 'Captain Marvel|Carol Danvers@Carol Danvers',
      'Scarlet Witch|Wanda|Wanda Maximoff@Scarlet Witch', 'Vision@Vision (Marvel Comics)', 'Falcon|Sam Wilson@Sam Wilson (Marvel Cinematic Universe)', 'Winter Soldier|Bucky|Bucky Barnes@Bucky Barnes',
      'Star-Lord|Starlord|Peter Quill@Star-Lord', 'Groot', 'Rocket Raccoon|Rocket@Rocket Raccoon', 'Gamora', 'Drax|Drax the Destroyer@Drax the Destroyer', 'Mantis@Mantis (Marvel Comics)',
      'Storm@Storm (Marvel Comics)', 'Cyclops@Cyclops (Marvel Comics)', 'Jean Grey|Phoenix', 'Professor X|Charles Xavier|Professor Xavier@Professor X', 'Beast@Beast (Marvel Comics)',
      'Rogue@Rogue (Marvel Comics)', 'Gambit@Gambit (Marvel Comics)', 'Nightcrawler@Nightcrawler (character)', 'Iceman@Iceman (Marvel Comics)', 'Colossus@Colossus (Marvel Comics)',
      'Daredevil@Daredevil (Marvel Comics character)', 'Punisher|The Punisher@Punisher', 'Luke Cage', 'Jessica Jones', 'Iron Fist@Iron Fist (character)', 'Moon Knight',
      'Ms. Marvel|Kamala Khan@Kamala Khan', 'She-Hulk|She Hulk', 'Shang-Chi|Shang Chi', 'Silver Surfer', 'Mister Fantastic|Mr Fantastic|Reed Richards@Mister Fantastic',
      'Invisible Woman|Sue Storm@Invisible Woman', 'Human Torch|Johnny Storm@Human Torch', 'The Thing|Thing|Ben Grimm@Thing (Marvel Comics)', 'Ghost Rider', 'Blade@Blade (character)',
      'Nick Fury', 'Miles Morales', 'Spider-Gwen|Gwen Stacy|Ghost-Spider@Spider-Gwen', 'War Machine', 'Squirrel Girl', 'Nova@Nova (Richard Rider)', 'Adam Warlock', 'Sentry@Sentry (Robert Reynolds)',
      'Yelena Belova|Yelena', 'America Chavez', 'Echo@Echo (Marvel Comics)',
    ],
  },
  {
    id: 'entertainment-marvel-movie', genre: g, prompt: 'Name a Marvel Cinematic Universe movie.', popularity: 'pageviews',
    answers: [
      'Iron Man@Iron Man (2008 film)', 'The Incredible Hulk|Incredible Hulk@The Incredible Hulk (film)', 'Iron Man 2', 'Thor@Thor (film)', 'Captain America: The First Avenger|The First Avenger',
      'The Avengers|Avengers@The Avengers (2012 film)', 'Iron Man 3', 'Thor: The Dark World|The Dark World', 'Captain America: The Winter Soldier|The Winter Soldier|Winter Soldier',
      'Guardians of the Galaxy@Guardians of the Galaxy (film)', 'Avengers: Age of Ultron|Age of Ultron', 'Ant-Man@Ant-Man (film)', 'Captain America: Civil War|Civil War',
      'Doctor Strange@Doctor Strange (2016 film)', 'Guardians of the Galaxy Vol. 2|Guardians 2', 'Spider-Man: Homecoming|Homecoming', 'Thor: Ragnarok|Ragnarok',
      'Black Panther@Black Panther (film)', 'Avengers: Infinity War|Infinity War', 'Ant-Man and the Wasp', 'Captain Marvel@Captain Marvel (film)', 'Avengers: Endgame|Endgame',
      'Spider-Man: Far From Home|Far From Home', 'Black Widow@Black Widow (2021 film)', 'Shang-Chi and the Legend of the Ten Rings|Shang-Chi', 'Eternals@Eternals (film)',
      'Spider-Man: No Way Home|No Way Home', 'Doctor Strange in the Multiverse of Madness|Multiverse of Madness', 'Thor: Love and Thunder|Love and Thunder',
      'Black Panther: Wakanda Forever|Wakanda Forever', 'Ant-Man and the Wasp: Quantumania|Quantumania', 'Guardians of the Galaxy Vol. 3|Guardians 3', 'The Marvels',
      'Deadpool & Wolverine|Deadpool and Wolverine', 'Captain America: Brave New World|Brave New World@Captain America: Brave New World', 'Thunderbolts*|Thunderbolts',
      'The Fantastic Four: First Steps|Fantastic Four|Fantastic Four: First Steps', 'Spider-Man: Brand New Day|Brand New Day',
    ],
  },
  {
    id: 'entertainment-pokemon', genre: g, prompt: 'Name a Pokémon.', popularity: 'hand', answers: pokemon,
    notes: 'All 151 from Generation I plus well-known later ones; extend as players name more.',
  },
  {
    id: 'entertainment-nintendo-character', genre: g, prompt: 'Name a Nintendo character.', popularity: 'hand',
    answers: [
      'Mario#6', 'Luigi#5', 'Princess Peach|Peach#5', 'Bowser#5', 'Yoshi#5', 'Link#5', 'Princess Zelda|Zelda#5', 'Donkey Kong|DK#5', 'Kirby#5', 'Pikachu#4', 'Toad#4',
      'Wario#4', 'Waluigi#4', 'Ganondorf|Ganon#3', 'Samus|Samus Aran#3', 'Fox McCloud|Fox#3', 'Diddy Kong#3', 'Princess Daisy|Daisy#3', 'Rosalina#3', 'Bowser Jr.|Bowser Jr|Bowser Junior#3',
      'King Dedede|Dedede#3', 'Meta Knight#3', 'Isabelle#3', 'Tom Nook#3', 'Villager#2', 'Inkling#2', 'Captain Falcon#2', 'Ness#2', 'Marth#2', 'Pit#2',
      'Shy Guy#2', 'Koopa Troopa|Koopa#2', 'Boo#2', 'Goomba#2', 'Toadette#2', 'Birdo#2', 'Dry Bones#2', 'Lakitu#1', 'King Boo#2', 'Captain Toad#1', 'Olimar|Captain Olimar#1',
      'Falco#1', 'Ike#1', 'Lucina#1', 'Ice Climbers#1', 'Little Mac#1', 'Pac-Man#1', 'Sonic#2', 'Tingle#1', 'Navi#2', 'Midna#1', 'Epona#1', 'Cranky Kong#1', 'Funky Kong#1',
      'Petey Piranha|Piranha Plant#1', 'Chain Chomp#1', 'Kamek#1', 'Ridley#1', 'Pauline#1', 'Professor E. Gadd|E Gadd#1', 'Nabbit#1', 'Shadow the Hedgehog#1',
    ],
  },
  {
    id: 'entertainment-halftime-performer', genre: g, prompt: 'Name a Super Bowl halftime show headliner.', popularity: 'pageviews',
    answers: [
      'Michael Jackson', 'Prince@Prince (musician)', 'Beyoncé|Beyonce', 'Rihanna', 'Usher@Usher (musician)', 'Kendrick Lamar|Kendrick', 'The Weeknd|Weeknd', 'Shakira', 'Jennifer Lopez|J.Lo|JLo',
      'Dr. Dre|Dr Dre', 'Snoop Dogg|Snoop', 'Eminem', '50 Cent', 'Mary J. Blige|Mary J Blige', 'Lady Gaga', 'Katy Perry', 'Bruno Mars', 'Coldplay', 'Justin Timberlake',
      'Madonna', 'Maroon 5', 'Travis Scott', 'Big Boi', 'Red Hot Chili Peppers', 'Missy Elliott', 'Lenny Kravitz', 'The Black Eyed Peas|Black Eyed Peas', 'The Who',
      'Bruce Springsteen', 'Tom Petty|Tom Petty and the Heartbreakers', 'Rolling Stones|The Rolling Stones', 'Paul McCartney', 'Janet Jackson', 'U2', 'Aerosmith',
      'NSYNC|N Sync|*NSYNC', 'Britney Spears', 'Gloria Estefan', 'Stevie Wonder', 'Christina Aguilera', 'Phil Collins', 'Diana Ross', 'Gwen Stefani|No Doubt@No Doubt',
      'Sting@Sting (musician)', 'Shania Twain', 'Kid Rock', 'Bad Bunny', 'Tom Jones@Tom Jones (singer)', 'Nelly', 'P. Diddy|Diddy|Puff Daddy@Sean Combs', 'Anderson .Paak|Anderson Paak', 'SZA', 'Ludacris', 'Lil Jon',
      'Toni Braxton', 'Boyz II Men', 'Smokey Robinson', 'Martha Reeves', 'Queen Latifah', 'Savion Glover', 'Lil Wayne', 'Pink@Pink (singer)', 'Jessie J', 'Chris Stapleton',
    ],
    notes: 'Headliners and well-known guest performers, 1993 to 2026.',
  },
  {
    id: 'entertainment-best-picture', genre: g, prompt: 'Name a movie that won the Oscar for Best Picture.', popularity: 'pageviews',
    wikidata: `SELECT ?item ?itemLabel ?article WHERE {
      ?item p:P166 ?award. ?award ps:P166 wd:Q102427. ?item wdt:P31 wd:Q11424.
      OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>. }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`,
  },
  {
    id: 'entertainment-board-or-card-game', genre: g, prompt: 'Name a board game or card game.', popularity: 'pageviews',
    answers: [
      'Monopoly@Monopoly (game)', 'Chess', 'Checkers|draughts@Checkers', 'Scrabble', 'Clue|Cluedo@Cluedo', 'Uno@Uno (card game)', 'Candy Land|Candyland', 'Chutes and Ladders|Snakes and Ladders@Snakes and ladders',
      'Sorry!|Sorry@Sorry! (game)', 'Trouble@Trouble (board game)', 'Battleship@Battleship (game)', 'Connect Four|Connect 4', 'Jenga', 'Operation@Operation (game)', 'The Game of Life|Life|Game of Life@The Game of Life',
      'Risk@Risk (game)', 'Catan|Settlers of Catan@Catan', 'Ticket to Ride@Ticket to Ride (board game)', 'Pandemic@Pandemic (board game)', 'Codenames@Codenames (board game)', 'Exploding Kittens',
      'Cards Against Humanity', 'Apples to Apples', 'Poker', 'Blackjack', 'Go Fish', 'Old Maid@Old maid (card game)', 'War@War (card game)', 'Solitaire|Klondike@Klondike (solitaire)', 'Spades@Spades (card game)',
      'Hearts@Hearts (card game)', 'Rummy', 'Bridge@Contract bridge', 'Crazy Eights|Crazy 8s', 'Speed@Speed (card game)', 'Egyptian Ratscrew|Egyptian Rat Screw|ERS', 'Slapjack',
      'Mahjong|mah jong@Mahjong', 'Go@Go (game)', 'Backgammon', 'Dominoes|domino', 'Yahtzee', 'Boggle', 'Pictionary', 'Trivial Pursuit', 'Guess Who?|Guess Who@Guess Who?',
      'Mouse Trap@Mouse Trap (board game)', 'Hungry Hungry Hippos', 'Stratego', 'Othello|Reversi@Reversi', 'Mancala', 'Pokémon Trading Card Game|Pokemon cards|Pokemon TCG@Pokémon Trading Card Game',
      'Magic: The Gathering|Magic|MTG', 'Yu-Gi-Oh!|Yugioh|Yu-Gi-Oh@Yu-Gi-Oh! Trading Card Game', 'Phase 10', 'Skip-Bo|Skip Bo', 'Taboo@Taboo (game)', 'Sushi Go!|Sushi Go', 'Hanafuda',
      'Bananagrams', 'Wingspan@Wingspan (board game)', 'Splendor@Splendor (game)', 'Carcassonne@Carcassonne (board game)', 'Dungeons & Dragons|D&D|Dungeons and Dragons',
    ],
  },
  {
    id: 'entertainment-social-media-app', genre: g, prompt: 'Name a social media app.', popularity: 'pageviews',
    answers: [
      'Instagram|IG|Insta', 'TikTok|Tik Tok', 'Snapchat|Snap', 'Facebook|FB', 'X|Twitter@Twitter', 'YouTube', 'Reddit', 'Pinterest', 'LinkedIn', 'Discord',
      'WhatsApp|Whatsapp', 'Threads@Threads (social network)', 'BeReal|Be Real', 'Tumblr', 'Telegram@Telegram (software)', 'WeChat', 'Twitch@Twitch (service)', 'Bluesky',
      'Messenger|Facebook Messenger@Facebook Messenger', 'Vine@Vine (service)', 'Myspace|MySpace', 'Clubhouse@Clubhouse (app)', 'Google+|Google Plus', 'Musical.ly|Musically',
      'Line@Line (software)', 'Kik@Kik Messenger', 'VSCO', 'Lemon8', 'Mastodon@Mastodon (social network)', 'Truth Social', 'Quora', 'Nextdoor', 'Yik Yak', 'Weibo|Sina Weibo@Sina Weibo',
      'Xiaohongshu|RedNote|Red Note@Xiaohongshu', 'Kuaishou', 'Douyin', 'Strava', 'Letterboxd', 'Goodreads', 'Roblox', 'Signal@Signal (software)', 'Gas@Gas (app)', 'Locket@Locket Widget',
    ],
  },
  ...template({ genre: g, popularity: 'hand' }, 'entertainment-character-from', (s) => `Name a character from ${s}.`, {
    'The Office': ['Michael Scott|Michael#6', 'Dwight Schrute|Dwight#6', 'Jim Halpert|Jim#5', 'Pam Beesly|Pam|Pam Halpert#5', 'Andy Bernard|Andy#4', 'Kevin Malone|Kevin#4',
      'Angela Martin|Angela#4', 'Oscar Martinez|Oscar#4', 'Stanley Hudson|Stanley#4', 'Ryan Howard|Ryan#3', 'Kelly Kapoor|Kelly#3', 'Creed Bratton|Creed#3', 'Meredith Palmer|Meredith#3',
      'Phyllis Vance|Phyllis#3', 'Toby Flenderson|Toby#3', 'Erin Hannon|Erin#3', 'Darryl Philbin|Darryl#3', 'Jan Levinson|Jan#3', 'Holly Flax|Holly#3', 'Gabe Lewis|Gabe#2',
      'Robert California#2', 'Nellie Bertram|Nellie#2', 'Karen Filippelli|Karen#2', 'Roy Anderson|Roy#2', 'David Wallace#2', 'Todd Packer#2', 'Mose Schrute|Mose#2',
      'Clark Green|Clark#1', 'Pete Miller|Pete#1', 'Deangelo Vickers#1', 'Bob Vance#2', 'Hank Tate|Hank#1', 'Nate Nickerson|Nate#1', 'Cathy Simms#1', 'Charles Miner#1', 'Jo Bennett#1', 'Prison Mike#2'],
    Friends: ['Rachel Green|Rachel#6', 'Ross Geller|Ross#6', 'Monica Geller|Monica#5', 'Chandler Bing|Chandler#5', 'Joey Tribbiani|Joey#5', 'Phoebe Buffay|Phoebe#5',
      'Gunther#4', 'Janice#4', 'Mike Hannigan|Mike#3', 'Richard Burke|Richard#3', 'Emily Waltham|Emily#2', 'Carol Willick|Carol#3', 'Susan Bunch|Susan#2', 'Ben Geller|Ben#3',
      'Emma Geller-Green|Emma#2', 'Ursula Buffay|Ursula#3', 'Jack Geller|Jack#2', 'Judy Geller|Judy#2', 'Frank Buffay Jr.|Frank Jr#2', 'Tag Jones|Tag#2', 'Paul Stevens|Paul#2',
      'Charlie Wheeler|Charlie#2', 'Kathy#2', 'David#2', 'Mr. Heckles|Heckles#2', 'Joshua Burgin|Joshua#1', 'Barry Farber|Barry#2', 'Mona#2', 'Eddie Menuek|Eddie#1',
      'Estelle Leonard|Estelle#2', 'Amy Green|Amy#2', 'Jill Green|Jill#1', 'Gavin Mitchell|Gavin#1', 'Pete Becker|Pete#1', 'Ugly Naked Guy#3', 'Marcel#3'],
    'Harry Potter': ['Harry Potter|Harry#6', 'Hermione Granger|Hermione#6', 'Ron Weasley|Ron#6', 'Albus Dumbledore|Dumbledore#5', 'Lord Voldemort|Voldemort|Tom Riddle#5',
      'Severus Snape|Snape#5', 'Draco Malfoy|Draco|Malfoy#5', 'Rubeus Hagrid|Hagrid#5', 'Sirius Black|Sirius#4', 'Dobby#4', 'Neville Longbottom|Neville#4', 'Luna Lovegood|Luna#4',
      'Ginny Weasley|Ginny#4', 'Fred Weasley|Fred#3', 'George Weasley|George#3', 'Minerva McGonagall|McGonagall#4', 'Bellatrix Lestrange|Bellatrix#4', 'Remus Lupin|Lupin#3',
      'Cedric Diggory|Cedric#3', 'Dolores Umbridge|Umbridge#3', 'Lucius Malfoy|Lucius#3', 'Hedwig#3', 'Peter Pettigrew|Wormtail#3', 'Cho Chang|Cho#3', 'Molly Weasley#2',
      'Arthur Weasley#2', 'Percy Weasley|Percy#2', 'Bill Weasley#2', 'Charlie Weasley#2', 'James Potter#2', 'Lily Potter#2', 'Argus Filch|Filch#2', 'Nymphadora Tonks|Tonks#2',
      'Alastor Moody|Mad-Eye Moody|Moody#2', 'Gilderoy Lockhart|Lockhart#2', 'Kreacher#2', 'Fawkes#2', 'Crookshanks#1', 'Scabbers#2', 'Dudley Dursley|Dudley#3', 'Vernon Dursley#2',
      'Petunia Dursley#2', 'Viktor Krum|Krum#2', 'Fleur Delacour|Fleur#2', 'Moaning Myrtle|Myrtle#2', 'Nearly Headless Nick#1', 'Peeves#1', 'Quirinus Quirrell|Quirrell#2',
      'Horace Slughorn|Slughorn#1', 'Gellert Grindelwald|Grindelwald#2', 'Newt Scamander#2', 'Kingsley Shacklebolt#1', 'Aragog#1', 'Buckbeak#2', 'Grawp#1', 'Seamus Finnigan#1', 'Dean Thomas#1', 'Oliver Wood#1'],
    'SpongeBob SquarePants': ['SpongeBob SquarePants|SpongeBob|Spongebob#6', 'Patrick Star|Patrick#6', 'Squidward Tentacles|Squidward#5', 'Mr. Krabs|Mr Krabs|Eugene Krabs#5',
      'Sandy Cheeks|Sandy#5', 'Plankton|Sheldon Plankton#5', 'Gary|Gary the Snail#4', 'Mrs. Puff|Mrs Puff#4', 'Pearl Krabs|Pearl#3', 'Karen#3', 'Larry the Lobster|Larry#2',
      'Mermaid Man#3', 'Barnacle Boy#3', 'Patchy the Pirate|Patchy#2', 'Flying Dutchman#2', 'King Neptune|Neptune#2', 'Squilliam Fancyson|Squilliam#2', 'Bubble Bass#2',
      'Man Ray#1', 'Dirty Bubble#1', 'Old Man Jenkins#1', 'DoodleBob#2', 'Mystery the Seahorse#1', 'Fred#2', 'Kevin the Sea Cucumber#1', 'Painty the Pirate#1',
      'Potty the Parrot#1', 'Nat Peterson#1', 'Purple Doctor Fish#1', 'The Hash-Slinging Slasher|Hash Slinging Slasher#2', 'Rock#1', 'Mr. Puff|Puff#1'],
  }),
  {
    id: 'entertainment-apex-legend', genre: g, prompt: 'Name a playable character (legend) in Apex Legends.', popularity: 'hand',
    answers: [
      'Wraith#6', 'Bloodhound#5', 'Pathfinder#5', 'Lifeline#5', 'Octane#5', 'Gibraltar#4', 'Bangalore#4', 'Caustic#4', 'Mirage#4', 'Horizon#4', 'Wattson#3',
      'Crypto#3', 'Revenant#3', 'Loba#3', 'Rampart#3', 'Fuse#3', 'Valkyrie#3', 'Seer#3', 'Ash#3', 'Mad Maggie|Maggie#2', 'Newcastle#2', 'Vantage#2', 'Catalyst#2',
      'Ballistic#2', 'Conduit#2', 'Alter#2', 'Sparrow#1',
    ],
    notes: "Kaiz's Fortnite/COD/Apex prompt, Apex version. Check new legends each season.",
  },
  {
    id: 'entertainment-call-of-duty-game', genre: g, prompt: 'Name a Call of Duty game.', popularity: 'hand',
    answers: [
      'Call of Duty: Modern Warfare|Modern Warfare|MW#5', 'Call of Duty: Black Ops|Black Ops|BO1|Black Ops 1#6', 'Call of Duty: Black Ops II|Black Ops 2|BO2#5',
      'Call of Duty: Modern Warfare 2|Modern Warfare 2|MW2#5', 'Call of Duty: Warzone|Warzone#5', 'Call of Duty: Black Ops III|Black Ops 3|BO3#4', 'Call of Duty: Modern Warfare 3|Modern Warfare 3|MW3#4',
      'Call of Duty: World at War|World at War|WaW#4', 'Call of Duty 4: Modern Warfare|Call of Duty 4|COD4#3', 'Call of Duty: Black Ops 4|Black Ops 4|BO4#3',
      'Call of Duty: Black Ops Cold War|Black Ops Cold War|Cold War#3', 'Call of Duty: Black Ops 6|Black Ops 6|BO6#4', 'Call of Duty: Black Ops 7|Black Ops 7|BO7#3',
      'Call of Duty: Ghosts|Ghosts#3', 'Call of Duty: Advanced Warfare|Advanced Warfare|AW#3', 'Call of Duty: Infinite Warfare|Infinite Warfare|IW#2', 'Call of Duty: WWII|WWII|WW2#3',
      'Call of Duty: Vanguard|Vanguard#2', 'Call of Duty: Mobile|COD Mobile#3', 'Call of Duty 2#1', 'Call of Duty 3#1', 'Call of Duty (2003)|Call of Duty 1|the original Call of Duty#1',
      'Call of Duty: Finest Hour|Finest Hour#1', 'Call of Duty: Big Red One|Big Red One#1', 'Call of Duty: Warzone Mobile|Warzone Mobile#1',
    ],
    notes: "Kaiz's Fortnite/COD/Apex prompt, COD version. Fortnite POIs change every season, so they wait until a current list is checked.",
  },
];
