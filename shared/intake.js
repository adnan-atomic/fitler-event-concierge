// Guided intake questionnaire for booked clients. Corporate events only for now.
// Food, bar and dietary options follow Fitler Club's event menus.
// type: chips (single), multi, text, number, longtext

const COMMON_START = [
  { id: 'occasion', type: 'text', prompt: 'In a sentence, what is the event for?',
    placeholder: 'e.g. Annual leadership offsite with a dinner on night one' },
  { id: 'date', type: 'text', prompt: 'What is the date of your event?',
    placeholder: 'e.g. Thursday, March 12',
    note: 'Your coordinator confirms every detail with you.' },
  { id: 'guests', type: 'number', prompt: 'Roughly how many guests are you expecting?', placeholder: '60' },
  { id: 'timing', type: 'chips', prompt: 'What time of day works best?',
    options: ['Breakfast / morning', 'Midday', 'Afternoon', 'Evening', 'Full day', 'Multi-day'] },
];

const CORPORATE = [
  { id: 'format', type: 'multi', prompt: 'Which formats should the day include?',
    options: ['Meeting / workshop', 'Presentations or keynote', 'Breakout sessions', 'Seated dinner', 'Cocktail reception', 'Networking', 'Screening or product launch'] },
  { id: 'agenda', type: 'longtext', prompt: 'Sketch the agenda as you see it today. Rough is perfect.',
    placeholder: '9:00 arrivals & coffee, 9:30 strategy session, 12:30 lunch, 6:30 dinner…' },
  { id: 'branding', type: 'chips', prompt: 'Would you like branding on site (signage, welcome screen)?',
    options: ['Yes', 'Maybe', 'No'] },
];

const COMMON_END = [
  { id: 'fnb', type: 'chips', prompt: 'Which dining style feels right?',
    options: ['Plated dinner', 'Dinner buffet', "Passed hors d'oeuvres & stations", 'Continental breakfast', 'Not sure yet'] },
  { id: 'dietary', type: 'multi', prompt: 'Any dietary needs we should plan around?',
    options: ['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free', 'Nut allergy', 'Shellfish allergy', 'None that I know of'] },
  { id: 'dietary_detail', type: 'text', prompt: 'If you know them, roughly how many guests for each need?', placeholder: 'e.g. 6 vegan, 2 nut allergies', optional: true },
  { id: 'bar', type: 'chips', prompt: 'And for the bar?',
    options: ['Deluxe hosted bar', 'Premium hosted bar', 'No bar', 'Not sure yet'] },
  { id: 'av', type: 'multi', prompt: 'What AV will you need?',
    options: ['Projector & screen', 'Wireless microphones', 'Podium', 'Livestream / hybrid', 'On-site AV technician', 'None'] },
  { id: 'arrival', type: 'chips', prompt: 'How will most guests arrive?',
    options: ['Driving (parking needed)', 'Rideshare / taxi', 'Train or transit', 'Walking / local', 'A mix'] },
  { id: 'rooms', type: 'chips', prompt: 'Will any guests need hotel rooms?', options: ['Yes', 'Possibly', 'No'] },
  { id: 'approvers', type: 'text', prompt: 'Who else needs to sign off on the plan?',
    placeholder: 'e.g. My CFO approves budget; our CEO approves the agenda',
    note: 'We use this to make your guide easy to share with them.' },
  { id: 'budget', type: 'chips', prompt: 'Do you have a working budget in mind? (optional)',
    options: ['Under $5k', '$5k–$15k', '$15k–$35k', '$35k+', 'Prefer to discuss'], optional: true },
  { id: 'anything', type: 'longtext', prompt: 'Anything else we should know, or questions this didn’t cover?',
    placeholder: 'Your coordinator reads every word.', optional: true },
];

export function intakeQuestions() {
  return [...COMMON_START, ...CORPORATE, ...COMMON_END];
}
