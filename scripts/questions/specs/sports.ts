import type { QuestionSpec } from '../spec';

const g = 'entertainment' as const;

/** "Full name|aliases" -> answer with the team article as its Wikipedia title. */
const teams = (list: string[]) => list.map((t) => (t.includes('@') ? t : `${t}@${t.split('|')[0]}`));

/** FBS programs: "School|aliases~Nickname"; Wikipedia title is "<School> <Nickname> football". */
const fbs = (list: string[]) => {
  const nicks = list.map((t) => t.split('~')[1]!);
  return list.map((t) => {
    const [names, nick] = t.split('~') as [string, string];
    const school = names.split('|')[0]!;
    // A nickname alone only counts when one school uses it.
    const unique = nicks.filter((n) => n === nick).length === 1;
    const wiki = school === 'Miami (OH)' ? 'Miami RedHawks football' : `${school} ${nick} football`;
    return `${names}|${school} ${nick}${unique ? `|${nick}` : ''}@${wiki}`;
  });
};

export const sports: QuestionSpec[] = [
  {
    id: 'entertainment-nfl-team', genre: g, prompt: 'Name a current NFL team.', popularity: 'pageviews',
    answers: teams(['Arizona Cardinals|Cardinals', 'Atlanta Falcons|Falcons', 'Baltimore Ravens|Ravens', 'Buffalo Bills|Bills', 'Carolina Panthers|Panthers',
      'Chicago Bears|Bears', 'Cincinnati Bengals|Bengals', 'Cleveland Browns|Browns', 'Dallas Cowboys|Cowboys', 'Denver Broncos|Broncos', 'Detroit Lions|Lions',
      'Green Bay Packers|Packers', 'Houston Texans|Texans', 'Indianapolis Colts|Colts', 'Jacksonville Jaguars|Jaguars|Jags', 'Kansas City Chiefs|Chiefs',
      'Las Vegas Raiders|Raiders|Oakland Raiders', 'Los Angeles Chargers|Chargers|LA Chargers', 'Los Angeles Rams|Rams|LA Rams', 'Miami Dolphins|Dolphins',
      'Minnesota Vikings|Vikings', 'New England Patriots|Patriots|Pats', 'New Orleans Saints|Saints', 'New York Giants|Giants', 'New York Jets|Jets',
      'Philadelphia Eagles|Eagles', 'Pittsburgh Steelers|Steelers', 'San Francisco 49ers|49ers|Niners|Forty Niners', 'Seattle Seahawks|Seahawks',
      'Tampa Bay Buccaneers|Buccaneers|Bucs', 'Tennessee Titans|Titans', 'Washington Commanders|Commanders']),
    notes: 'Bounded at 32, so the top answers will be common: fine for an easy round slot.',
  },
  {
    id: 'entertainment-nba-team', genre: g, prompt: 'Name a current NBA team.', popularity: 'pageviews',
    answers: teams(['Atlanta Hawks|Hawks', 'Boston Celtics|Celtics', 'Brooklyn Nets|Nets', 'Charlotte Hornets|Hornets', 'Chicago Bulls|Bulls',
      'Cleveland Cavaliers|Cavaliers|Cavs', 'Dallas Mavericks|Mavericks|Mavs', 'Denver Nuggets|Nuggets', 'Detroit Pistons|Pistons', 'Golden State Warriors|Warriors|GSW',
      'Houston Rockets|Rockets', 'Indiana Pacers|Pacers', 'Los Angeles Clippers|Clippers|LA Clippers', 'Los Angeles Lakers|Lakers|LA Lakers', 'Memphis Grizzlies|Grizzlies',
      'Miami Heat|Heat', 'Milwaukee Bucks|Bucks', 'Minnesota Timberwolves|Timberwolves|Wolves', 'New Orleans Pelicans|Pelicans', 'New York Knicks|Knicks',
      'Oklahoma City Thunder|Thunder|OKC', 'Orlando Magic|Magic', 'Philadelphia 76ers|76ers|Sixers', 'Phoenix Suns|Suns', 'Portland Trail Blazers|Trail Blazers|Blazers',
      'Sacramento Kings|Kings', 'San Antonio Spurs|Spurs', 'Toronto Raptors|Raptors', 'Utah Jazz|Jazz', 'Washington Wizards|Wizards']),
  },
  {
    id: 'entertainment-mlb-team', genre: g, prompt: 'Name a current MLB team.', popularity: 'pageviews',
    answers: teams(['Arizona Diamondbacks|Diamondbacks|D-backs', 'Atlanta Braves|Braves', 'Baltimore Orioles|Orioles|O\'s', 'Boston Red Sox|Red Sox', 'Chicago Cubs|Cubs',
      'Chicago White Sox|White Sox', 'Cincinnati Reds|Reds', 'Cleveland Guardians|Guardians|Cleveland Indians', 'Colorado Rockies|Rockies', 'Detroit Tigers|Tigers',
      'Houston Astros|Astros', 'Kansas City Royals|Royals', 'Los Angeles Angels|Angels', 'Los Angeles Dodgers|Dodgers|LA Dodgers', 'Miami Marlins|Marlins',
      'Milwaukee Brewers|Brewers', 'Minnesota Twins|Twins', 'New York Mets|Mets', 'New York Yankees|Yankees', 'Athletics|A\'s|Oakland Athletics|Oakland A\'s@Oakland Athletics',
      'Philadelphia Phillies|Phillies', 'Pittsburgh Pirates|Pirates', 'San Diego Padres|Padres', 'San Francisco Giants|SF Giants', 'Seattle Mariners|Mariners',
      'St. Louis Cardinals|St Louis Cardinals', 'Tampa Bay Rays|Rays', 'Texas Rangers@Texas Rangers (baseball)', 'Toronto Blue Jays|Blue Jays', 'Washington Nationals|Nationals|Nats']),
  },
  {
    id: 'entertainment-nhl-team', genre: g, prompt: 'Name a current NHL team.', popularity: 'pageviews',
    answers: teams(['Anaheim Ducks|Ducks', 'Boston Bruins|Bruins', 'Buffalo Sabres|Sabres', 'Calgary Flames|Flames', 'Carolina Hurricanes|Hurricanes|Canes',
      'Chicago Blackhawks|Blackhawks', 'Colorado Avalanche|Avalanche|Avs', 'Columbus Blue Jackets|Blue Jackets', 'Dallas Stars|Stars', 'Detroit Red Wings|Red Wings',
      'Edmonton Oilers|Oilers', 'Florida Panthers', 'Los Angeles Kings|LA Kings', 'Minnesota Wild|Wild', 'Montreal Canadiens|Canadiens|Habs', 'Nashville Predators|Predators|Preds',
      'New Jersey Devils|Devils', 'New York Islanders|Islanders', 'New York Rangers', 'Ottawa Senators|Senators|Sens', 'Philadelphia Flyers|Flyers',
      'Pittsburgh Penguins|Penguins|Pens', 'San Jose Sharks|Sharks', 'Seattle Kraken|Kraken', 'St. Louis Blues|St Louis Blues|Blues', 'Tampa Bay Lightning|Lightning|Bolts',
      'Toronto Maple Leafs|Maple Leafs|Leafs', 'Utah Mammoth|Mammoth|Utah Hockey Club', 'Vancouver Canucks|Canucks', 'Vegas Golden Knights|Golden Knights',
      'Washington Capitals|Capitals|Caps', 'Winnipeg Jets']),
    notes: 'Utah Mammoth was renamed in 2025; check before each season.',
  },
  {
    id: 'entertainment-d1-football-college', genre: g, prompt: 'Name a D1 (FBS) college football school.', popularity: 'pageviews',
    answers: fbs([
      'Alabama|Bama~Crimson Tide', 'Georgia|UGA~Bulldogs', 'Ohio State|OSU~Buckeyes', 'Michigan|UMich~Wolverines', 'Texas|UT~Longhorns', 'LSU|Louisiana State~Tigers',
      'Clemson~Tigers', 'Notre Dame~Fighting Irish', 'USC|Southern California~Trojans', 'Oregon~Ducks', 'Florida|UF~Gators', 'Oklahoma|OU~Sooners', 'Penn State~Nittany Lions',
      'Tennessee~Volunteers', 'Auburn~Tigers', 'Texas A&M|A&M|Texas AM~Aggies', 'Florida State|FSU~Seminoles', 'Miami|Miami (FL)|The U~Hurricanes', 'Wisconsin~Badgers',
      'Iowa~Hawkeyes', 'Nebraska~Cornhuskers', 'Washington|UW~Huskies', 'UCLA~Bruins', 'Stanford~Cardinal', 'Utah~Utes', 'Ole Miss|Mississippi~Rebels',
      'Mississippi State~Bulldogs', 'Arkansas~Razorbacks', 'South Carolina~Gamecocks', 'Kentucky~Wildcats', 'Missouri|Mizzou~Tigers', 'Vanderbilt|Vandy~Commodores',
      'Oklahoma State~Cowboys', 'TCU~Horned Frogs', 'Baylor~Bears', 'Texas Tech~Red Raiders', 'Kansas State|K-State~Wildcats', 'Kansas~Jayhawks', 'Iowa State~Cyclones',
      'West Virginia~Mountaineers', 'BYU|Brigham Young~Cougars', 'Cincinnati~Bearcats', 'Houston~Cougars', 'UCF|Central Florida~Knights', 'Arizona~Wildcats',
      'Arizona State|ASU~Sun Devils', 'Colorado~Buffaloes', 'Michigan State~Spartans', 'Minnesota~Golden Gophers', 'Illinois~Fighting Illini', 'Northwestern~Wildcats',
      'Purdue~Boilermakers', 'Indiana~Hoosiers', 'Maryland~Terrapins', 'Rutgers~Scarlet Knights', 'Virginia Tech~Hokies', 'Virginia|UVA~Cavaliers', 'North Carolina|UNC~Tar Heels',
      'NC State~Wolfpack', 'Duke~Blue Devils', 'Wake Forest~Demon Deacons', 'Georgia Tech~Yellow Jackets', 'Louisville~Cardinals', 'Pittsburgh|Pitt~Panthers',
      'Syracuse~Orange', 'Boston College|BC~Eagles', 'California|Cal|Berkeley~Golden Bears', 'SMU|Southern Methodist~Mustangs', 'Oregon State~Beavers', 'Washington State|Wazzu~Cougars',
      'Boise State~Broncos', "Hawaii|Hawai'i|UH|Manoa~Rainbow Warriors", 'San Diego State|SDSU~Aztecs', 'Fresno State~Bulldogs', 'San Jose State|SJSU~Spartans', 'UNLV~Rebels',
      'Nevada~Wolf Pack', 'Wyoming~Cowboys', 'Air Force~Falcons', 'Colorado State~Rams', 'Utah State~Aggies', 'New Mexico~Lobos', 'Army|West Point~Black Knights', 'Navy~Midshipmen',
      'Memphis~Tigers', 'Tulane~Green Wave', 'Tulsa~Golden Hurricane', 'South Florida|USF~Bulls', 'East Carolina|ECU~Pirates', 'Temple~Owls', 'Rice~Owls', 'UTSA~Roadrunners',
      'North Texas|UNT~Mean Green', 'Charlotte~49ers', 'Florida Atlantic|FAU~Owls', 'UAB~Blazers', 'Marshall~Thundering Herd', 'Appalachian State|App State~Mountaineers',
      'Coastal Carolina~Chanticleers', 'James Madison|JMU~Dukes', 'Georgia Southern~Eagles', 'Georgia State~Panthers', 'Old Dominion|ODU~Monarchs', 'Troy~Trojans',
      'South Alabama~Jaguars', 'Louisiana|Louisiana-Lafayette|UL Lafayette~Ragin\' Cajuns', 'Louisiana Tech~Bulldogs', 'Southern Miss|Southern Mississippi~Golden Eagles',
      'Arkansas State~Red Wolves', 'Texas State~Bobcats', 'Liberty~Flames', 'Western Kentucky|WKU~Hilltoppers', 'Middle Tennessee|MTSU~Blue Raiders', 'Jacksonville State~Gamecocks',
      'Sam Houston|Sam Houston State~Bearkats', 'New Mexico State~Aggies', 'UTEP~Miners', 'FIU|Florida International~Panthers', 'Kennesaw State~Owls', 'Toledo~Rockets',
      'Ohio|Ohio University~Bobcats', 'Miami (OH)|Miami of Ohio|Miami University|Miami RedHawks~RedHawks', 'Bowling Green~Falcons', 'Kent State~Golden Flashes', 'Akron~Zips', 'Buffalo~Bulls',
      'Northern Illinois|NIU~Huskies', 'Western Michigan~Broncos', 'Central Michigan~Chippewas', 'Eastern Michigan~Eagles', 'Ball State~Cardinals', 'UConn|Connecticut~Huskies',
      'UMass|Massachusetts~Minutemen', 'Delaware~Fightin\' Blue Hens', 'Missouri State~Bears',
    ]),
    notes: 'FBS only (~136). Football program articles give popularity.',
  },
];
