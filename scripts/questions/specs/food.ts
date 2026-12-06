import { template, type QuestionSpec } from '../spec';

const g = 'food' as const;

export const food: QuestionSpec[] = [
  {
    id: 'food-pizza-topping', genre: g, prompt: 'Name a pizza topping.', popularity: 'pageviews',
    answers: [
      'Pepperoni', 'Cheese|mozzarella@Mozzarella', 'Sausage|Italian sausage@Italian sausage', 'Mushrooms|mushroom@Edible mushroom', 'Onions|onion@Onion',
      'Green peppers|bell peppers|peppers|green pepper|bell pepper@Bell pepper', 'Black olives|olives|olive@Olive', 'Pineapple', 'Ham', 'Bacon', 'Chicken',
      'Anchovies|anchovy@Anchovies as food', 'Jalapeños|jalapenos|jalapeno@Jalapeño', 'Spinach', 'Tomatoes|tomato@Tomato', 'Basil', 'Garlic', 'Ground beef|beef|hamburger@Ground beef',
      'Salami', 'Meatballs|meatball@Meatball', 'Canadian bacon|back bacon@Back bacon', 'Artichoke|artichoke hearts@Artichoke', 'Feta|feta cheese@Feta',
      'Parmesan|parmesan cheese@Parmesan', 'Ricotta', 'Arugula|rocket@Eruca vesicaria', 'Prosciutto', 'Banana peppers|banana pepper@Banana pepper', 'Red onion',
      'Sun-dried tomatoes|sun dried tomatoes@Sun-dried tomato', 'Corn|sweetcorn@Maize', 'Eggplant|aubergine', 'Shrimp', 'Barbecue chicken|BBQ chicken@Barbecue chicken',
      'Spam@Spam (food)', 'Kalua pig|kalua pork@Kalua', 'Hot honey|honey@Honey', 'Egg@Egg as food', 'Broccoli', 'Zucchini', 'Pesto', 'Buffalo chicken@Buffalo wing',
    ],
  },
  {
    id: 'food-fast-food-chain', genre: g, prompt: 'Name a fast-food chain.', popularity: 'pageviews',
    answers: [
      "McDonald's|McDonalds|McD's|Mickey D's", 'Burger King|BK', "Wendy's|Wendys", 'Taco Bell', 'KFC|Kentucky Fried Chicken', 'Subway@Subway (restaurant)',
      'Chick-fil-A|Chick fil A|Chickfila', 'Popeyes|Popeyes Louisiana Kitchen', 'In-N-Out Burger|In-N-Out|In N Out', 'Five Guys', 'Shake Shack', 'Chipotle|Chipotle Mexican Grill',
      'Panda Express', "Domino's|Dominos|Domino's Pizza", 'Pizza Hut', "Papa John's|Papa Johns", 'Little Caesars|Little Caesar\'s', "Arby's|Arbys", 'Sonic|Sonic Drive-In@Sonic Drive-In',
      "Carl's Jr.|Carls Jr|Carl's Jr", "Hardee's|Hardees", 'Jack in the Box|JITB', 'Whataburger', 'Del Taco', "Raising Cane's|Raising Canes|Canes@Raising Cane's Chicken Fingers",
      "Dairy Queen|DQ", "Culver's|Culvers", 'White Castle@White Castle (restaurant)', 'Krystal@Krystal (restaurant)', 'Wingstop', 'Panera Bread|Panera', 'Starbucks', "Dunkin'|Dunkin|Dunkin Donuts|Dunkin' Donuts@Dunkin' Donuts",
      'Tim Hortons|Tim Horton\'s', 'Jollibee', "Zippy's|Zippys", 'L&L Hawaiian Barbecue|L&L|L and L|L&L Drive-Inn', 'Teriyaki Madness', 'Qdoba', 'El Pollo Loco',
      "Church's Texas Chicken|Church's Chicken|Churchs", 'Bojangles@Bojangles (restaurant)', 'Long John Silver\'s|Long John Silvers', 'Jimmy John\'s|Jimmy Johns', "Jersey Mike's|Jersey Mikes",
      'Firehouse Subs', 'Wienerschnitzel', 'Steak n Shake', 'Checkers|Rally\'s@Checkers Drive-In', 'Smashburger', 'Freddy\'s|Freddys@Freddy\'s Frozen Custard & Steakburgers',
      'Mos Burger', 'Yoshinoya', 'Pieology', 'Blaze Pizza', 'Sbarro', 'Auntie Anne\'s|Auntie Annes', 'Cinnabon', 'Krispy Kreme',
    ],
  },
  {
    id: 'food-breakfast-food', genre: g, prompt: 'Name a breakfast food.', popularity: 'pageviews',
    answers: [
      'Pancakes|pancake@Pancake', 'Waffles|waffle@Waffle', 'Eggs|egg|scrambled eggs|fried eggs@Egg as food', 'Bacon', 'Sausage', 'Toast@Toast (food)', 'French toast',
      'Cereal|breakfast cereal@Breakfast cereal', 'Oatmeal|porridge|oats@Porridge', 'Bagel|bagels', 'Muffin|muffins', 'Croissant|croissants', 'Omelette|omelet',
      'Hash browns|hashbrowns|hash brown', 'Yogurt|yoghurt|greek yogurt@Yogurt', 'Granola', 'Fruit', 'Banana', 'Smoothie', 'Breakfast burrito', 'Biscuits and gravy|biscuits',
      'Eggs Benedict', 'Avocado toast', 'Donut|doughnut|donuts@Doughnut', 'Crepes|crepe|crêpe@Crêpe', 'Grits', 'Cinnamon roll|cinnamon rolls|cinnabon@Cinnamon roll',
      'Spam musubi|musubi@Spam musubi', 'Loco moco', 'Portuguese sausage@Linguiça', 'Breakfast sandwich|egg sandwich|Egg McMuffin@Breakfast sandwich', 'Quiche',
      'Chilaquiles', 'Huevos rancheros', 'Shakshuka', 'Congee|jook|rice porridge', 'Malasada|malasadas', 'Pop-Tarts|pop tarts|poptart', 'Coffee', 'Orange juice|OJ',
      'Scone|scones', 'Corned beef hash|hash', 'Fried rice', 'Acai bowl|açaí bowl@Açaí na tigela', 'Chicken and waffles',
    ],
  },
  {
    id: 'food-ice-cream-flavor', genre: g, prompt: 'Name a flavor of ice cream.', popularity: 'pageviews',
    answers: [
      'Vanilla@Vanilla ice cream', 'Chocolate@Chocolate ice cream', 'Strawberry@Strawberry ice cream', 'Mint chocolate chip|mint chip|mint@Mint chocolate chip',
      'Cookies and cream|cookies n cream|cookies & cream|oreo@Cookies and cream', 'Cookie dough|chocolate chip cookie dough@Cookie dough ice cream', 'Rocky road@Rocky road ice cream',
      'Butter pecan', 'Neapolitan@Neapolitan ice cream', 'Pistachio@Pistachio ice cream', 'Coffee@Coffee ice cream', 'Salted caramel|caramel@Salted caramel',
      'Chocolate chip@Chocolate chip ice cream', 'Moose tracks', 'Birthday cake|cake batter@Birthday cake ice cream', 'Cotton candy@Cotton candy (ice cream)', 'Rainbow sherbet|sherbet@Sherbet (frozen dessert)',
      'Green tea|matcha@Green tea ice cream', 'Ube', 'Mango@Mango ice cream', 'Coconut', 'Banana', 'Peanut butter', 'Black cherry|cherry@Cherry', 'Butterscotch',
      'Tutti frutti', 'Spumoni', 'Stracciatella@Stracciatella (ice cream)', 'Dulce de leche', 'Rum raisin|rum and raisin@Rum raisin', 'French vanilla',
      'Pralines and cream|praline', 'Cherry Garcia', 'Chunky Monkey', 'Phish Food', 'Black sesame', 'Lychee', 'Haupia', 'Kona coffee', 'Bubblegum|bubble gum@Bubble gum',
      'Superman@Superman ice cream', 'Pumpkin', 'Lavender', 'Honey lavender', 'Red bean@Red bean ice cream', 'Taro',
    ],
  },
  {
    id: 'food-candy', genre: g, prompt: 'Name a candy.', popularity: 'pageviews',
    answers: [
      'Snickers', 'Skittles@Skittles (confectionery)', "M&M's|M&Ms|MnMs|M and Ms", "Reese's Peanut Butter Cups|Reeses|Reese's|Reese's Cups", 'Kit Kat|KitKat', 'Twix', 'Hershey bar|Hershey\'s|Hersheys@Hershey bar',
      'Starburst@Starburst (confectionery)', 'Sour Patch Kids', 'Swedish Fish', 'Twizzlers', 'Nerds@Nerds (candy)', 'Milky Way@Milky Way (chocolate bar)', '3 Musketeers|Three Musketeers@3 Musketeers (chocolate bar)',
      'Butterfinger', 'Baby Ruth', 'Almond Joy', 'Mounds@Mounds (candy bar)', 'Jolly Rancher', 'Laffy Taffy', 'Airheads|AirHeads@AirHeads', 'Warheads|Warheads candy@Warheads (candy)', 'Hi-Chew|Hi Chew',
      'Haribo|gummy bears@Haribo', 'Gummy worms|gummy worm@Gummy worm', 'Tootsie Roll', 'Tootsie Pop', 'Dum Dums', 'Blow Pop', 'Life Savers|Lifesavers', 'Jelly Belly|jelly beans@Jelly Belly',
      'Candy corn', 'Peeps', "Hershey's Kisses|Kisses|Hershey Kisses", 'Lindt|Lindor@Lindt & Sprüngli', 'Ferrero Rocher', 'Toblerone', 'Kinder Bueno|Kinder@Kinder Bueno', 'Mike and Ike|Mike & Ike',
      'Junior Mints', 'Milk Duds', 'Whoppers', 'Rolo', 'PayDay@PayDay (candy)', 'Heath bar|Heath@Heath bar', 'York Peppermint Pattie|York', 'Pop Rocks',
      'Ring Pop', 'Push Pop', 'Fun Dip', 'Pocky', 'Pez', 'Smarties@Smarties (wafer candy)', 'Sweet Tarts|SweeTarts@SweeTarts', 'Werther\'s Original|Werthers',
      'Cotton candy', 'Lollipop', 'Caramel', 'Fudge', 'Rock candy', 'Li hing mui|li hing@Li hing mui', 'White Rabbit|White Rabbit candy@White Rabbit (candy)',
    ],
  },
  {
    id: 'food-condiment-or-sauce', genre: g, prompt: 'Name a condiment or sauce.', popularity: 'pageviews',
    answers: [
      'Ketchup|catsup', 'Mustard|yellow mustard@Mustard (condiment)', 'Mayonnaise|mayo', 'Ranch|ranch dressing@Ranch dressing', 'Barbecue sauce|BBQ sauce|bbq',
      'Hot sauce', 'Sriracha', 'Soy sauce|shoyu', 'Teriyaki sauce|teriyaki@Teriyaki', 'Tabasco|Tabasco sauce@Tabasco sauce', 'Salsa@Salsa (sauce)', 'Guacamole|guac',
      'Relish', 'Hummus', 'Tartar sauce', 'Honey mustard', 'Sweet chili sauce|sweet chili|sweet chilli@Sweet chili sauce', 'Hoisin sauce|hoisin', 'Oyster sauce',
      'Fish sauce', 'Worcestershire sauce|worcestershire', 'Pesto', 'Marinara|marinara sauce|tomato sauce@Marinara sauce', 'Alfredo sauce|alfredo', 'Gravy',
      'Hollandaise sauce|hollandaise', 'Tzatziki', 'Aioli', 'Chimichurri', 'Buffalo sauce|buffalo@Buffalo wing', 'Thousand Island dressing|thousand island',
      'Vinegar', 'Balsamic vinegar|balsamic', 'Olive oil', 'Sour cream', 'Cocktail sauce', 'Ponzu', 'Gochujang', 'Chili oil|chili crisp|chilli oil@Chili oil',
      'Tahini', 'Maple syrup|syrup', 'Wasabi', 'Kewpie mayo|Kewpie@Kewpie (mayonnaise)', 'Furikake', 'Aloha shoyu', 'Chick-fil-A sauce', 'Big Mac sauce|special sauce@Big Mac',
    ],
  },
  {
    id: 'food-breakfast-cereal', genre: g, prompt: 'Name a breakfast cereal.', popularity: 'pageviews',
    answers: [
      'Cheerios', 'Frosted Flakes', 'Froot Loops|Fruit Loops', 'Lucky Charms', 'Cinnamon Toast Crunch|CTC', "Cap'n Crunch|Captain Crunch|Capn Crunch",
      'Corn Flakes|cornflakes', 'Rice Krispies', 'Cocoa Puffs', 'Apple Jacks', 'Honey Nut Cheerios', 'Raisin Bran', 'Special K', 'Fruity Pebbles|Pebbles@Pebbles cereal',
      'Cocoa Pebbles', 'Trix@Trix (cereal)', 'Reese\'s Puffs|Reeses Puffs', 'Honey Bunches of Oats', 'Golden Grahams', 'Cookie Crisp', 'Frosted Mini-Wheats|Mini Wheats|Mini-Wheats',
      'Kix@Kix (cereal)', 'Chex', 'Corn Pops', 'Cocoa Krispies', 'Count Chocula', 'Honey Smacks|Smacks', 'Life@Life (cereal)', 'Wheaties', 'Grape-Nuts|Grape Nuts',
      'Shredded Wheat', 'Cracklin\' Oat Bran', 'Golden Crisp', 'Crunch Berries|Cap\'n Crunch\'s Crunch Berries@Cap\'n Crunch', 'Krave@Krave (cereal)', 'Corn Chex', 'Rice Chex',
      'Kashi@Kashi (company)', 'Granola', 'Muesli', 'Weetabix', 'Coco Pops', 'Oreo O\'s|Oreo Os', 'Honeycomb@Honeycomb (cereal)', 'French Toast Crunch', 'Waffle Crisp',
    ],
  },
  {
    id: 'food-pasta', genre: g, prompt: 'Name a type of pasta.', popularity: 'pageviews',
    answers: [
      'Spaghetti', 'Penne', 'Macaroni|elbow macaroni|mac', 'Fettuccine|fettucine|fettuccini', 'Linguine|linguini', 'Lasagna|lasagne', 'Ravioli', 'Rigatoni',
      'Farfalle|bow tie|bowtie|bow ties', 'Fusilli|rotini|spirals', 'Tortellini', 'Rotini', 'Orzo', 'Gnocchi', 'Angel hair|capellini@Capellini', 'Ziti', 'Orecchiette',
      'Pappardelle', 'Tagliatelle', 'Bucatini', 'Conchiglie|shells|pasta shells|shell pasta', 'Manicotti', 'Cannelloni', 'Vermicelli', 'Ditalini', 'Cavatappi',
      'Gemelli@Gemelli (pasta)', 'Radiatori', 'Rotelle|wagon wheels|ruote', 'Campanelle', 'Tortelloni', 'Paccheri', 'Mafaldine', 'Stelline|stars', 'Agnolotti', 'Cavatelli', 'Strozzapreti',
      'Ramen', 'Udon', 'Soba', 'Saimin', 'Lo mein', 'Egg noodles',
    ],
    notes: 'Asian noodles accepted; most players will count them.',
  },
  {
    id: 'food-dessert', genre: g, prompt: 'Name a dessert.', popularity: 'pageviews',
    answers: [
      'Ice cream', 'Cake', 'Cheesecake', 'Brownie|brownies@Chocolate brownie', 'Cookie|cookies|chocolate chip cookie@Cookie', 'Pie', 'Apple pie', 'Pumpkin pie',
      'Tiramisu', 'Crème brûlée|creme brulee', 'Pudding', 'Mochi', 'Shave ice|shaved ice|shave ice@Shave ice', 'Malasada|malasadas', 'Haupia', 'Butter mochi',
      'Cupcake|cupcakes', 'Donut|doughnut@Doughnut', 'Churro|churros', 'Flan@Crème caramel', 'Panna cotta', 'Sundae', 'Banana split', 'Milkshake', 'Gelato', 'Frozen yogurt|froyo',
      'Macaron|macarons', 'Éclair|eclair|eclairs', 'Cannoli', 'Baklava', 'Mousse|chocolate mousse@Mousse', 'Pavlova@Pavlova (cake)', 'Trifle', 'Cobbler@Cobbler (food)',
      'Crêpe|crepe|crepes@Crêpe', 'Lava cake|molten chocolate cake|chocolate lava cake@Molten chocolate cake', 'Carrot cake', 'Red velvet cake|red velvet', 'Tres leches cake|tres leches',
      'Key lime pie', 'Lemon bar|lemon bars@Lemon bar', 'S\'mores|smores|smore', 'Popsicle|ice pop@Ice pop', 'Fudge', 'Halo-halo|halo halo', 'Leche flan', 'Chocolate covered strawberries|chocolate-covered strawberries@Chocolate-covered fruit',
      'Bread pudding', 'Strawberry shortcake@Shortcake', 'Coco puffs|Liliha coco puff@Liliha Bakery', 'Dobash cake|dobash@Doberge cake', 'Waffle', 'Funnel cake',
    ],
  },
  {
    id: 'food-soda', genre: g, prompt: 'Name a soda or soft drink brand.', popularity: 'pageviews',
    answers: [
      'Coca-Cola|Coke|Coca Cola', 'Pepsi', 'Sprite@Sprite (drink)', 'Dr Pepper|Dr. Pepper', 'Mountain Dew|Mtn Dew', 'Fanta', '7 Up|7Up|Seven Up', 'Diet Coke',
      'Coke Zero|Coca-Cola Zero Sugar@Coca-Cola Zero Sugar', 'Pepsi Max|Pepsi Zero Sugar', 'Root beer', 'A&W Root Beer|A&W', 'Barq\'s|Barqs', 'Mug Root Beer|Mug@Mug Root Beer',
      'Canada Dry', 'Schweppes', 'Ginger ale', 'Sunkist@Sunkist (soft drink)', 'Crush@Crush (drink)', 'Squirt@Squirt (soda)', 'Fresca', 'Sierra Mist|Starry@Starry (drink)',
      'Mello Yello', 'Big Red@Big Red (soda)', 'Jarritos', 'Ramune', 'Red Bull', 'Monster|Monster Energy@Monster Energy', 'Olipop', 'Poppi', 'Cactus Cooler',
      'Shasta@Shasta (soft drink)', 'Faygo', 'RC Cola|Royal Crown@RC Cola', 'Vernors', 'Cheerwine', 'Inca Kola', 'Irn-Bru|Irn Bru', 'Tab@Tab (drink)', 'Surge@Surge (drink)',
      'Hawaiian Sun', 'La Croix|LaCroix', 'Calpico', 'Orangina',
    ],
  },
  {
    id: 'food-hawaiian-dish', genre: g, prompt: 'Name a Hawaiian dish.', popularity: 'hand',
    answers: [
      'Poke|poké#6', 'Spam musubi|musubi#5', 'Loco moco#5', 'Kalua pig|kalua pork|kalua#5', 'Laulau|lau lau#5', 'Poi#5', 'Plate lunch#4', 'Haupia#4',
      'Lomi-lomi salmon|lomi salmon|lomi lomi salmon#4', 'Saimin#4', 'Huli-huli chicken|huli huli chicken|huli huli#4', 'Shave ice|shaved ice#4', 'Malasada|malasadas#4',
      'Chicken long rice|long rice#3', 'Garlic shrimp|shrimp truck#3', 'Mac salad|macaroni salad#3', 'Squid luau|luau#2', 'Pipikaula#2', 'Poi mochi#2', 'Butter mochi#3',
      'Manapua|char siu bao|bao#3', 'Spam fried rice|fried rice#2', 'Teriyaki beef|teri beef#2', 'Kalbi|galbi#2', 'Chicken katsu|katsu#3', 'Mochiko chicken#2',
      'Pastele|pasteles#2', 'Opihi#2', 'Tako poke#2', 'Ahi poke#3', 'Kulolo#1', 'Okinawan sweet potato|sweet potato#1', 'Portuguese bean soup#2', 'Oxtail soup#2',
      'Beef stew#2', 'Lumpia#1', 'Chili and rice|chili rice#1', 'Andagi|sata andagi#1', 'Li hing mango#1', 'Kalo|taro#1', 'Hawaiian pizza#2', 'Fish and poi|poi and fish#1',
      'Spam and eggs|Spam eggs and rice#2', 'Portuguese sausage|Portuguese sausage eggs and rice#2', 'Furikake salmon#1', 'Ahi katsu#1', 'Smoked meat#1',
    ],
    notes: 'Hand-rated by Claude; Kaiz to adjust. Local favourites from other cultures count.',
  },
  ...template({ genre: g, popularity: 'pageviews' }, 'food-dish-from', (c) => `Name a dish from ${c}.`, {
    Japan: [
      'Sushi', 'Ramen', 'Tempura', 'Sashimi', 'Udon', 'Soba', 'Teriyaki', 'Tonkatsu|katsu', 'Miso soup|miso', 'Onigiri|rice ball', 'Takoyaki', 'Okonomiyaki',
      'Yakitori', 'Gyoza|potstickers', 'Donburi', 'Katsudon', 'Gyudon|beef bowl', 'Oyakodon', 'Curry rice|Japanese curry@Japanese curry', 'Mochi', 'Edamame',
      'Shabu-shabu|shabu shabu', 'Sukiyaki', 'Unagi|eel@Unagi', 'Yakisoba', 'Natto|nattō@Nattō', 'Karaage', 'Omurice', 'Tamagoyaki', 'Dango', 'Taiyaki', 'Dorayaki',
      'Bento', 'Wagyu', 'Matcha', 'Chawanmushi', 'Oden', 'Hand roll|temaki@Temaki', 'Kaiseki', 'Nikujaga',
    ],
    Mexico: [
      'Tacos|taco', 'Burritos|burrito', 'Enchiladas|enchilada', 'Quesadilla|quesadillas', 'Nachos', 'Tamales|tamale', 'Guacamole|guac', 'Salsa@Salsa (sauce)',
      'Churros|churro', 'Pozole|posole', 'Mole@Mole (sauce)', 'Chilaquiles', 'Elote|Mexican street corn', 'Tostadas|tostada@Tostada (tortilla)', 'Fajitas|fajita', 'Chimichanga',
      'Carne asada', 'Al pastor|tacos al pastor', 'Carnitas', 'Birria', 'Menudo@Menudo (soup)', 'Huevos rancheros', 'Sopes|sope', 'Flautas|taquitos@Taquito',
      'Chiles rellenos|chile relleno@Chile relleno', 'Tortilla soup', 'Ceviche', 'Pico de gallo', 'Queso|queso dip@Chile con queso', 'Tres leches cake|tres leches',
      'Flan@Crème caramel', 'Horchata', 'Gorditas|gordita', 'Torta@Torta (sandwich)', 'Tlayuda', 'Cochinita pibil', 'Barbacoa', 'Huaraches@Huarache (food)', 'Esquites',
    ],
    Italy: [
      'Pizza', 'Spaghetti', 'Lasagna|lasagne', 'Risotto', 'Ravioli', 'Gnocchi', 'Carbonara|spaghetti carbonara', 'Fettuccine Alfredo|alfredo', 'Tiramisu',
      'Gelato', 'Cannoli', 'Bruschetta', 'Caprese salad|caprese', 'Minestrone', 'Pesto', 'Osso buco', 'Chicken parmesan|chicken parm|chicken parmigiana@Parmigiana',
      'Arancini', 'Focaccia', 'Calzone', 'Panna cotta', 'Polenta', 'Prosciutto', 'Bolognese|spaghetti bolognese@Bolognese sauce',
      'Cacio e pepe', 'Penne alla vodka|vodka pasta', 'Margherita pizza|pizza margherita@Pizza Margherita', 'Biscotti', 'Antipasto', 'Ciabatta', 'Panettone',
      'Saltimbocca', 'Carpaccio', 'Stromboli@Stromboli (food)', 'Tortellini', 'Affogato', 'Cacciatore|chicken cacciatore', 'Limoncello', 'Espresso',
    ],
  }),
];
