// Fitler Club knowledge base, from the files Fitler Club shared (December 2026):
//   Private Events deck, Event Complex floor plan with measurements, Event Selections,
//   Continental Breakfast, Plated Dinner, Fall & Winter and Spring & Summer Dinner Buffets,
//   Bar Pricing, and Know Before You Go (Event Complex).
// Anything Fitler has not provided yet (lunch menu, AV list, deposit, cancellation and
// guarantee terms, load-in times) is NOT invented: the app says the coordinator confirms it.
// Corporate events only for now.

const MON_THU = [1, 2, 3, 4];
const SUN_WED = [0, 1, 2, 3];
const THU_SAT = [4, 5, 6];
const ALL = [0, 1, 2, 3, 4, 5, 6];

export const KB = {
  venue: {
    name: 'Fitler Club',
    address: '24 S 24th Street, Philadelphia, PA 19103',
    email: 'events@fitlerclub.com',
    phone: '215-575-9092',
    eventComplexSqft: 10000,
    hotelRooms: 14,
    scope: 'Corporate events',
  },

  // Rooms, from the Private Events deck (specification boxes) and the Event Complex floor plan.
  // capacity/caps: seated and standing capacities from Fitler Club's PartySlate venue page (Dec 2026), used to suggest rooms.
  // photos: the first is the room's featured photo from PartySlate, the second from the Private Events deck.
  spaces: [
    { id: 'ballroom', name: 'The Ballroom', level: 'Event Complex', sqft: 4200, dims: "52' 5\" × 85' 2\"",
      tagline: 'A modern, urban space that speaks to your sense of style; a blank canvas to create the perfect setting.',
      capacity: ['250 seated', '250 standing'],
      caps: { reception: 250, seated: 250, theatre: 250, max: 250 },
      functions: ['Receptions', 'Seated dinner', 'Conference meetings'],
      rental: '$2,500',
      minimums: [{ label: 'Monday–Thursday', days: MON_THU, amount: 20000 }, { label: 'Friday & Sunday', days: [5, 0], amount: 35000 }, { label: 'Saturday', days: [6], amount: 50000 }],
      photos: ['/spaces/ballroom-ps.jpg', '/spaces/ballroom-1.jpg', '/spaces/ballroom-2.jpg'] },
    { id: 'garden', name: 'The Garden', level: 'Event Complex', sqft: 1800, dims: "104' 4\" × 20' 4\"",
      tagline: 'A gathering space before the big event inside, or the spot for a more intimate outdoor event.',
      capacity: ['150 seated', '150 standing'],
      caps: { seated: 150, reception: 150, max: 150 },
      functions: ['Receptions', 'Cocktail hour', 'Seated dinner'],
      rental: '$2,000',
      minimums: [{ label: 'Sunday–Wednesday', days: SUN_WED, amount: 4000 }, { label: 'Thursday–Saturday', days: THU_SAT, amount: 10000 }],
      photos: ['/spaces/garden-ps.jpg', '/spaces/garden-2.jpg', '/spaces/garden-1.jpg'], outdoor: true },
    { id: 'trophy', name: 'The Trophy Room', level: 'Event Complex', sqft: 2475, dims: null, sqftNote: 'including the Mezzanine',
      tagline: 'The most unique event space in Philadelphia, with bowling lanes and a mezzanine.',
      capacity: ['150 seated', '150 standing'],
      caps: { reception: 150, seated: 150, max: 150 },
      functions: ['Cocktail hours', 'Receptions', 'After parties'],
      rental: '$1,000 per hour',
      minimums: [{ label: 'Sunday–Wednesday', days: SUN_WED, amount: 4000 }, { label: 'Thursday–Saturday', days: THU_SAT, amount: 10000 }],
      photos: ['/spaces/trophy-1.jpg', '/spaces/trophy-2.jpg'] },
    { id: 'founders', name: 'The Founders Room', level: 'Level 2', sqft: 450,
      capacity: ['15 seated', '15 standing'], caps: { seated: 15, reception: 15, max: 15 },
      functions: ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Meetings'],
      rental: 'AM $1,000 · PM $1,500', minimums: [],
      photos: ['/spaces/founders-ps.jpg', '/spaces/founders-1.jpg', '/spaces/founders-2.jpg'] },
    { id: 'chefs', name: "The Chef's Table", level: 'Level 2', sqft: 575,
      capacity: ['32 seated', '40 standing'], caps: { seated: 32, reception: 40, max: 40 },
      functions: ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Receptions', 'Meetings'],
      rental: 'AM $1,500 · PM $2,000', minimums: [],
      photos: ['/spaces/chefs-ps.jpg', '/spaces/chefs-1.jpg', '/spaces/chefs-2.jpg'] },
    { id: 'gallery', name: 'The Gallery', level: 'Level 2', sqft: 2300,
      capacity: ['35 seated', '120 standing'], caps: { seated: 35, reception: 120, max: 120 },
      functions: ['Receptions'],
      rental: '$2,000', minimums: [{ label: 'Any day', days: ALL, amount: 8000 }],
      note: 'Events Monday–Friday must begin at 6:30pm or later.',
      photos: ['/spaces/gallery-ps.jpg', '/spaces/gallery-1.jpg', '/spaces/gallery-2.jpg'] },
    { id: 'terrace', name: 'The Terrace & Balcony', level: 'Level 2', sqft: 1590,
      capacity: ['60 seated', '75 standing'], caps: { seated: 60, reception: 75, max: 75 },
      functions: ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Receptions'],
      rental: '$2,000', minimums: [{ label: 'Any day', days: ALL, amount: 7000 }],
      photos: ['/spaces/terrace-ps.jpg', '/spaces/terrace-1.jpg'] },
    { id: 'screening', name: 'The Screening Room', level: 'Level 2', sqft: 575,
      capacity: ['39 seated', '39 standing'], caps: { theatre: 39, seated: 39, reception: 39, max: 39 },
      functions: ['Meetings', 'Parties'],
      rental: '$1,000', minimums: [],
      photos: ['/spaces/screening-ps.jpg', '/spaces/screening-1.jpg', '/spaces/screening-2.jpg'] },
    { id: 'backbar', name: 'The Back Bar', level: 'Level 2', sqft: 450,
      capacity: ['42 seated', '60 standing'], caps: { seated: 42, reception: 60, max: 60 },
      functions: ['Breakfast', 'Brunch', 'Lunch', 'Happy hours', 'Meetings'],
      rental: 'AM $1,500 · PM $2,000', minimums: [{ label: 'Any day', days: ALL, amount: 5000 }],
      photos: ['/spaces/backbar-ps.jpg', '/spaces/backbar-1.jpg', '/spaces/backbar-2.jpg'] },
  ],
  // Other areas named on the Event Complex floor plan (no specifications provided).
  floorPlanAreas: [{ name: 'Foyer', dims: "52' 8\" × 40' 5\"" }, { name: 'Vestibule' }, { name: 'Boardroom' }, { name: 'Trophy Room Mezzanine' }],
  minimumNote: 'Minimums include food, beverage and rental.',

  // Menus, with prices exactly as listed by Fitler Club.
  menus: [
    { id: 'continental', meal: 'Breakfast', name: 'Continental Breakfast', price: 25, unit: 'per person',
      includes: ['Fresh baked pastries, whipped butter, preserves', 'Orange, cranberry & grapefruit juices', 'Drip coffee & fine tea selections', 'Fresh fruit & seasonal berries', 'Philly bagels with cream cheese', 'Yogurt parfait'] },
    { id: 'passed1', meal: 'Reception', name: "Passed hors d'oeuvres, one hour (select six)", price: 40, unit: 'per person' },
    { id: 'passed2', meal: 'Reception', name: "Passed hors d'oeuvres, two hours (select eight)", price: 55, unit: 'per person' },
    { id: 'plated', meal: 'Dinner', name: 'Plated three-course dinner', price: 110, unit: 'per person',
      note: 'Select one appetizer, two entrées and one dessert. Entrée counts are required for events of 75 people or more. Vegetarian, vegan and gluten-free options available on request.' },
    { id: 'buffet_fw', meal: 'Dinner', name: 'Fall & Winter Dinner Buffet', price: 97, unit: 'per person', note: 'Minimum 20 guests. Seasonal dishes subject to change.', season: 'fall-winter' },
    { id: 'buffet_ss', meal: 'Dinner', name: 'Spring & Summer Dinner Buffet', price: 95, unit: 'per person', note: 'Minimum 20 guests.', season: 'spring-summer' },
  ],
  lunchNote: 'Lunch menu to be shared by your coordinator.',
  stations: {
    note: 'Market stations are priced for two hours of continuous service.',
    items: [
      { name: 'Meze', price: 22 }, { name: 'Italian Market', price: 20 }, { name: 'Cheese & Charcuterie', price: 24 },
      { name: 'Build Your Own Grain Bowls', price: 25 }, { name: 'On Toast (select three)', price: 22 }, { name: 'Garden Vegetables', price: 20 },
      { name: 'Kebabs (select three)', price: 25 }, { name: 'Flatbread Pizzas (select three)', price: 20 }, { name: 'Little Sandwiches (select three)', price: 25 },
      { name: 'Taqueria (select two)', price: 25 }, { name: 'Pasta Cotta (select two)', price: 20 }, { name: 'Les Brasserie', price: 35 },
      { name: 'Steakhouse (select two)', price: 65 }, { name: 'Raw Bar', price: 45 }, { name: 'Sushi', price: 45 },
    ],
  },
  // Plated dinner course choices (Plated Dinner menu).
  courses: {
    Appetizer: ['Roasted Beets', 'Baby Romaine Salad', 'Fitler Chopped Salad', 'Wedge Salad', 'Chef Salad'],
    'Entrée': ['Braised Beef Short Rib', 'Roasted Filet Mignon', 'Grilled Flat Iron', 'Roasted Chicken Breast', 'Seared Wild Caught Red Drum Bass', 'Roasted Branzino', 'Alaskan Halibut', 'Miso & Lime Marinated Tofu', 'Seasonal Ravioli'],
    'Second entrée': ['Braised Beef Short Rib', 'Roasted Filet Mignon', 'Grilled Flat Iron', 'Roasted Chicken Breast', 'Seared Wild Caught Red Drum Bass', 'Roasted Branzino', 'Alaskan Halibut', 'Miso & Lime Marinated Tofu', 'Seasonal Ravioli'],
    Dessert: ['Classic Cheesecake', 'Gâteau aux Amandes', "S'mores Tart", 'Toasted Meringue Opera Cake'],
  },
  courseOrder: ['Appetizer', 'Entrée', 'Second entrée', 'Dessert'],
  bar: [
    { id: 'deluxe', name: 'Deluxe hosted bar', firstHour: 20, addlHour: 10 },
    { id: 'premium', name: 'Premium hosted bar', firstHour: 30, addlHour: 15 },
  ],
  barNote: 'Tax & service charge additional.',
  dietary: ['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free', 'Nut allergy', 'Shellfish allergy'],
  dietaryNote: 'Fitler Club menus mark gluten-free, dairy-free and vegetarian dishes, and vegetarian, vegan and gluten-free options are available on request.',

  // Fitler Club has not shared an AV list yet: names only, no prices.
  av: [
    { id: 'screen', name: 'Projector & screen' },
    { id: 'mics', name: 'Wireless microphones' },
    { id: 'podium', name: 'Podium with microphone' },
    { id: 'stream', name: 'Livestream / hybrid package' },
    { id: 'tech', name: 'On-site AV technician' },
  ],
  avNote: 'AV options are confirmed by your coordinator for your space and program.',

  // Optional extras offered in the guide, all from Fitler Club's own documents.
  addons: [
    { id: 'passed1', name: "Passed hors d'oeuvres, one hour (select six)", category: 'Food & drink', price: 40, unit: 'per person' },
    { id: 'cheese', name: 'Cheese & Charcuterie station', category: 'Food & drink', price: 24, unit: 'per person', note: 'Two hours of continuous service' },
    { id: 'rawbar', name: 'Raw Bar station', category: 'Food & drink', price: 45, unit: 'per person', note: 'Two hours of continuous service' },
    { id: 'premium', name: 'Premium hosted bar (instead of deluxe)', category: 'Bar', price: 30, unit: 'per person, first hour', note: '+$15 per person each additional hour; tax & service charge additional' },
    { id: 'screening', name: 'The Screening Room', category: 'Space', price: 1000, unit: 'rental fee', note: 'Seats 39; meetings and parties' },
    { id: 'rooms', name: 'Hotel room block', category: 'Hospitality', price: null, unit: null, note: 'Discounts for blocks of 4 rooms or more' },
  ],

  arrival: {
    summary: 'Use 24 S 24th Street to find the Club\'s main entrance. For rideshare, continue down Ludlow Street to the Garden entrance. If your party has valet parking, the drop-off point is on the corner at the bottom of the street.',
    garages: ['Chestnut Apartments, 2400 Chestnut Street', 'Park America, 12 S 23rd Street', 'Schuylkill Banks Lot, 24th & Sansom Street'],
  },
  hotel: { rooms: 14, mix: '2 Specialty Suites, 3 Loft Suites, 9 Fitler Bedrooms', note: 'Hotel guests are members for their stay. Discounts available for hotel blocks of 4 rooms or more.' },
  membership: 'Preferred event pricing is available for members (membership@fitlerclub.com).',
  confirmedByCoordinator: 'Deposit, cancellation and guest-count guarantee terms are set out in your proposal and contract.',

  // Fitler Club's top five client questions (from the AI readiness assessment), answered from their files.
  faqs: [
    { id: 'layouts', q: 'What room layouts are possible?',
      a: 'The Ballroom seats 300 for a seated reception, 225–275 at rounds with a dance floor, or 300 theater style. The Garden seats 100 for dinner, and the Trophy Room holds 150 for a reception. On Level 2, the Chef\'s Table seats 32, the Founders Room 15, the Back Bar 42 seated or 60 standing, and the Terrace & Balcony 60 seated or 75 standing. Your coordinator confirms the best layout for your group.' },
    { id: 'dietary', q: 'Can you handle menus and dietary restrictions?',
      a: 'Yes. Our menus mark gluten-free, dairy-free and vegetarian dishes, and vegetarian, vegan and gluten-free options are available on request. For plated dinners of 75 guests or more, we ask for entrée counts.' },
    { id: 'access', q: 'How do guests get here, and where can they park?',
      a: 'Use 24 S 24th Street for the main entrance. Rideshare drivers should continue down Ludlow Street to the Garden entrance, and valet drop-off (if your event has it) is on the corner at the bottom of the street. Nearby parking: Chestnut Apartments (2400 Chestnut St), Park America (12 S 23rd St) and the Schuylkill Banks Lot (24th & Sansom).' },
    { id: 'cancellation', q: 'What is the cancellation policy and guest count guarantee?',
      a: 'Deposit, cancellation and guest-count guarantee terms are set out in your proposal and contract, and your coordinator will walk you through them.' },
    { id: 'av', q: 'What AV is available?',
      a: 'AV is arranged with your coordinator for your space and program. Let us know what you need, such as a screen, microphones or a livestream, and your coordinator will confirm the options.' },
  ],
  never: [
    'Never confirm that a date or space is available.',
    'Never quote a firm total price. Only show Fitler Club\'s listed prices, labelled, and indicative estimates, labelled as such.',
    'Never mention or suggest outside vendors.',
    'Never promise a discount, waiver or complimentary item.',
    'Never agree to anything outside standard policy.',
  ],
};

export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const range = (r) => (r ? `${money(r[0])}–${money(r[1])}` : 'priced in your proposal');
// Price label used everywhere a price appears.
export const priceText = (price, unit) => (price == null ? 'Priced in your proposal' : `${money(price)}${unit ? ` ${unit}` : ''}`);
export const spaceById = (id) => KB.spaces.find((s) => s.id === id);
export const sortCourses = (names) => [...names].sort((a, b) => (KB.courseOrder.indexOf(a) + 1 || 9) - (KB.courseOrder.indexOf(b) + 1 || 9));
// Food & beverage minimum for a room on a given weekday (0 = Sunday). null if none.
export const minimumFor = (space, weekday) => {
  if (!space?.minimums?.length) return null;
  if (weekday == null) return space.minimums;
  return space.minimums.find((m) => m.days.includes(weekday)) || null;
};
