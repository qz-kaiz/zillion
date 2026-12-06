import { template, type QuestionSpec } from '../spec';

const g = 'world' as const;

const africa = ['Algeria', 'Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Burundi', 'Cabo Verde|Cape Verde', 'Cameroon',
  'Central African Republic|CAR', 'Chad', 'Comoros', 'Democratic Republic of the Congo|DRC|DR Congo|Congo-Kinshasa|Zaire',
  'Republic of the Congo|Congo|Congo-Brazzaville', 'Djibouti', 'Egypt', 'Equatorial Guinea', 'Eritrea', 'Eswatini|Swaziland',
  'Ethiopia', 'Gabon', 'Gambia|The Gambia@The Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', "Ivory Coast|Cote d'Ivoire", 'Kenya', 'Lesotho',
  'Liberia', 'Libya', 'Madagascar', 'Malawi', 'Mali', 'Mauritania', 'Mauritius', 'Morocco', 'Mozambique', 'Namibia', 'Niger',
  'Nigeria', 'Rwanda', 'Sao Tome and Principe|Sao Tome@São Tomé and Príncipe', 'Senegal', 'Seychelles', 'Sierra Leone', 'Somalia',
  'South Africa|RSA', 'South Sudan', 'Sudan', 'Tanzania', 'Togo', 'Tunisia', 'Uganda', 'Zambia', 'Zimbabwe'];

const asia = ['Afghanistan', 'Armenia', 'Azerbaijan', 'Bahrain', 'Bangladesh', 'Bhutan', 'Brunei', 'Cambodia', 'China|PRC',
  'Cyprus', 'Georgia@Georgia (country)', 'India', 'Indonesia', 'Iran|Persia', 'Iraq', 'Israel', 'Japan', 'Jordan', 'Kazakhstan',
  'Kuwait', 'Kyrgyzstan', 'Laos', 'Lebanon', 'Malaysia', 'Maldives', 'Mongolia', 'Myanmar|Burma', 'Nepal',
  'North Korea|DPRK', 'Oman', 'Pakistan', 'Palestine|State of Palestine@State of Palestine', 'Philippines|the Philippines', 'Qatar', 'Russia', 'Saudi Arabia',
  'Singapore', 'South Korea|Korea|Republic of Korea', 'Sri Lanka', 'Syria', 'Taiwan', 'Tajikistan', 'Thailand', 'Timor-Leste|East Timor',
  'Turkey|Turkiye|Türkiye', 'Turkmenistan', 'United Arab Emirates|UAE', 'Uzbekistan', 'Vietnam|Viet Nam', 'Yemen'];

const europe = ['Albania', 'Andorra', 'Austria', 'Belarus', 'Belgium', 'Bosnia and Herzegovina|Bosnia', 'Bulgaria', 'Croatia',
  'Czech Republic|Czechia', 'Denmark', 'England', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Iceland',
  'Ireland|Republic of Ireland@Republic of Ireland', 'Italy', 'Kosovo', 'Latvia', 'Liechtenstein', 'Lithuania', 'Luxembourg', 'Malta',
  'Moldova', 'Monaco', 'Montenegro', 'Netherlands|Holland|the Netherlands', 'North Macedonia|Macedonia', 'Norway', 'Poland', 'Portugal',
  'Romania', 'San Marino', 'Scotland', 'Serbia', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Switzerland', 'Ukraine',
  'United Kingdom|UK|Great Britain|Britain', 'Vatican City|Vatican|Holy See', 'Wales'];

export const world: QuestionSpec[] = [
  ...template({ genre: g, popularity: 'pageviews', notes: 'Transcontinental countries count where most players would expect them.' },
    'world-country-in', (c) => `Name a country in ${c}.`, { Africa: africa, Asia: asia, Europe: europe }),
  {
    id: 'world-language', genre: g, prompt: 'Name a language.', popularity: 'pageviews', wikiSuffix: ' language',
    answers: [
      'English', 'Spanish', 'French', 'German', 'Chinese|Mandarin|Mandarin Chinese@Chinese language', 'Cantonese', 'Japanese', 'Korean',
      'Italian', 'Portuguese', 'Russian', 'Arabic', 'Hindi', 'Bengali', 'Urdu', 'Punjabi', 'Tamil', 'Telugu', 'Vietnamese', 'Thai',
      'Tagalog|Filipino', 'Ilocano', 'Indonesian', 'Malay', 'Turkish', 'Persian|Farsi', 'Hebrew', 'Greek', 'Latin', 'Dutch', 'Swedish',
      'Norwegian', 'Danish', 'Finnish', 'Polish', 'Ukrainian', 'Czech', 'Hungarian', 'Romanian', 'Swahili', 'Zulu', 'Amharic',
      'Hawaiian', 'Samoan', 'Tongan', 'Maori|Māori@Māori language', 'Irish|Gaelic', 'Welsh', 'Icelandic', 'Yiddish', 'Sanskrit',
      'Esperanto', 'Klingon', 'American Sign Language|ASL|sign language@American Sign Language', 'Navajo', 'Cherokee', 'Afrikaans', 'Croatian', 'Serbian',
    ],
  },
  {
    id: 'world-currency', genre: g, prompt: 'Name a currency.', popularity: 'pageviews',
    answers: [
      'US dollar|dollar|American dollar|USD@United States dollar', 'Euro', 'Japanese yen|yen', 'Pound sterling|pound|British pound|GBP',
      'Chinese yuan|yuan|renminbi|RMB@Renminbi', 'Indian rupee|rupee', 'Swiss franc|franc', 'Canadian dollar', 'Australian dollar',
      'Mexican peso|peso', 'South Korean won|won|Korean won', 'Russian ruble|ruble|rouble', 'Brazilian real|real', 'Bitcoin',
      'Ethereum', 'Dogecoin', 'Philippine peso', 'Thai baht|baht', 'Vietnamese dong|dong|đồng@Vietnamese đồng', 'Indonesian rupiah|rupiah',
      'Turkish lira|lira', 'Israeli new shekel|shekel|shekels@Israeli new shekel', 'Saudi riyal|riyal', 'UAE dirham|dirham@United Arab Emirates dirham',
      'South African rand|rand', 'Hong Kong dollar', 'Singapore dollar', 'New Zealand dollar', 'Swedish krona|krona', 'Norwegian krone|krone',
      'Danish krone', 'Polish złoty|zloty|złoty@Polish złoty', 'Egyptian pound', 'Nigerian naira|naira', 'Argentine peso',
      'Deutsche Mark|deutschmark|mark', 'Italian lira', 'Peseta|Spanish peseta@Spanish peseta', 'Drachma|Greek drachma@Greek drachma',
      'French franc', 'Kenyan shilling|shilling', 'Malaysian ringgit|ringgit', 'Pakistani rupee', 'Iranian rial|rial',
    ],
  },
  {
    id: 'world-australian-animal', genre: g, prompt: 'Name an animal native to Australia.', popularity: 'pageviews',
    answers: [
      'Kangaroo', 'Koala', 'Wombat', 'Platypus', 'Echidna', 'Emu', 'Wallaby', 'Tasmanian devil', 'Dingo', 'Kookaburra', 'Quokka',
      'Cassowary|Southern cassowary', 'Sugar glider', 'Possum|opossum@Phalangeriformes', 'Bilby', 'Numbat', 'Quoll', 'Bandicoot',
      'Thylacine|Tasmanian tiger', 'Cockatoo', 'Budgerigar|budgie|parakeet', 'Galah', 'Lyrebird', 'Frilled lizard|frilled-neck lizard',
      'Thorny devil', 'Saltwater crocodile|crocodile|croc', 'Funnel-web spider|funnel web spider|funnel web@Australian funnel-web spider',
      'Redback spider|redback', 'Taipan|inland taipan', 'Box jellyfish', 'Great white shark|shark', 'Bearded dragon',
      'Blue-ringed octopus|blue ringed octopus', 'Huntsman spider', 'Tree kangaroo', 'Black swan', 'Goanna', 'Flying fox|fruit bat@Flying fox',
      'Cane toad', 'Dugong', 'Rainbow lorikeet|lorikeet',
    ],
    notes: 'Cane toads were introduced, but most players will say them; accept.',
  },
  {
    id: 'world-ocean-or-sea', genre: g, prompt: 'Name an ocean or sea.', popularity: 'pageviews',
    answers: [
      'Pacific Ocean|Pacific', 'Atlantic Ocean|Atlantic', 'Indian Ocean', 'Arctic Ocean|Arctic', 'Southern Ocean|Antarctic Ocean',
      'Mediterranean Sea|Mediterranean', 'Caribbean Sea|Caribbean', 'Red Sea', 'Black Sea', 'Dead Sea', 'Caspian Sea', 'North Sea',
      'Baltic Sea', 'South China Sea', 'East China Sea', 'Sea of Japan|East Sea', 'Arabian Sea', 'Bering Sea', 'Coral Sea',
      'Tasman Sea', 'Philippine Sea', 'Aegean Sea', 'Adriatic Sea', 'Ionian Sea', 'Tyrrhenian Sea', 'Sargasso Sea', 'Gulf of Mexico',
      'Persian Gulf', 'Yellow Sea', 'Salton Sea', 'Sea of Okhotsk', 'Barents Sea', 'Norwegian Sea', 'Irish Sea', 'Celtic Sea',
      'Weddell Sea', 'Ross Sea', 'Labrador Sea', 'Bay of Bengal', 'Sea of Galilee', 'Aral Sea', 'Java Sea', 'Andaman Sea',
    ],
  },
  {
    id: 'world-island-nation', genre: g, prompt: 'Name an island nation.', popularity: 'pageviews',
    answers: [
      'Japan', 'Philippines|the Philippines', 'Indonesia', 'New Zealand', 'Iceland', 'United Kingdom|UK|Great Britain|Britain', 'Ireland|Republic of Ireland@Republic of Ireland',
      'Madagascar', 'Sri Lanka', 'Cuba', 'Jamaica', 'Haiti', 'Dominican Republic', 'Bahamas|the Bahamas@The Bahamas', 'Barbados',
      'Trinidad and Tobago|Trinidad', 'Fiji', 'Samoa', 'Tonga', 'Tuvalu', 'Kiribati', 'Nauru', 'Palau', 'Marshall Islands',
      'Federated States of Micronesia|Micronesia', 'Solomon Islands', 'Vanuatu', 'Papua New Guinea|PNG', 'Maldives', 'Mauritius',
      'Seychelles', 'Comoros', 'Cabo Verde|Cape Verde', 'Sao Tome and Principe|Sao Tome@São Tomé and Príncipe', 'Malta', 'Cyprus',
      'Singapore', 'Taiwan', 'Bahrain', 'Brunei', 'Timor-Leste|East Timor', 'Saint Lucia|St Lucia', 'Grenada', 'Dominica',
      'Antigua and Barbuda|Antigua', 'Saint Kitts and Nevis|St Kitts', 'Saint Vincent and the Grenadines|St Vincent', 'Australia',
    ],
    notes: 'Australia is a continent, but players will say it; accepted.',
  },
  {
    id: 'world-olympic-host-country', genre: g, prompt: 'Name a country that has hosted the Olympics.', popularity: 'pageviews',
    answers: [
      'United States|USA|US|America', 'France', 'Greece', 'United Kingdom|UK|Great Britain|England|Britain', 'Sweden', 'Belgium',
      'Netherlands|Holland', 'Germany|West Germany', 'Finland', 'Australia', 'Italy', 'Japan', 'Mexico', 'Canada', 'Soviet Union|USSR|Russia',
      'South Korea|Korea', 'Spain', 'China', 'Brazil', 'Switzerland', 'Norway', 'Austria', 'Yugoslavia|Bosnia|Bosnia and Herzegovina',
    ],
    notes: 'Summer and Winter Games, 1896 to 2024.',
  },
  {
    id: 'world-us-state', genre: g, prompt: 'Name a US state.', popularity: 'pageviews',
    answers: ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia@Georgia (U.S. state)',
      'Hawaii|Hawai\'i', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts',
      'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico',
      'New York@New York (state)', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island',
      'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington|Washington State@Washington (state)',
      'West Virginia', 'Wisconsin', 'Wyoming'],
  },
  {
    id: 'world-olympic-sport', genre: g, prompt: 'Name an Olympic sport.', popularity: 'pageviews',
    answers: [
      'Swimming@Swimming (sport)', 'Athletics|track and field|track@Track and field', 'Gymnastics', 'Basketball', 'Soccer|football|association football@Association football',
      'Volleyball', 'Beach volleyball', 'Tennis', 'Table tennis|ping pong', 'Badminton', 'Boxing', 'Wrestling', 'Judo', 'Taekwondo',
      'Fencing', 'Archery', 'Shooting@Shooting sports', 'Cycling', 'BMX', 'Mountain biking|mountain bike', 'Rowing@Rowing (sport)', 'Canoeing|kayaking|canoe|kayak',
      'Sailing@Sailing (sport)', 'Diving@Diving (sport)', 'Water polo', 'Artistic swimming|synchronized swimming', 'Equestrian|horse riding|equestrianism@Equestrianism',
      'Weightlifting|weight lifting@Olympic weightlifting', 'Handball', 'Field hockey|hockey', 'Rugby sevens|rugby', 'Golf', 'Triathlon',
      'Modern pentathlon|pentathlon', 'Skateboarding', 'Surfing', 'Sport climbing|climbing|rock climbing', 'Breaking|breakdancing@Breakdancing',
      'Marathon', 'Decathlon', 'Ice hockey', 'Figure skating', 'Speed skating', 'Alpine skiing|skiing', 'Cross-country skiing',
      'Ski jumping', 'Snowboarding', 'Bobsleigh|bobsled', 'Luge', 'Skeleton@Skeleton (sport)', 'Curling', 'Biathlon', 'Freestyle skiing',
      'Baseball', 'Softball', 'Karate', 'Lacrosse', 'Cricket', 'Flag football',
    ],
    notes: 'Summer and Winter, including LA 2028 additions (cricket, lacrosse, flag football).',
  },
];
