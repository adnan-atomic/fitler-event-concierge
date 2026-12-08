// Deterministic "template AI" used when no Anthropic key is configured or a model call fails.
// It also builds the single event PLAN that the guide, the internal briefing and the BEO all
// read from, so room setup, menus and parking can never disagree between them.
import { KB, money, priceText, spaceById, minimumFor } from '../shared/kb.js';
import { setupWithLayout } from '../shared/modules.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/i;

export function parseGuests(text = '') {
  const m = text.match(/(\d{2,4})\s*(?:-|–|to)?\s*(\d{2,4})?\s*(?:guests|people|attendees|ppl|pax|persons|colleagues|of us|employees|team members|friends|adults|directors|board members|executives|participants|partners|leaders|delegates|clients|staff)/i)
    || text.match(/(?:group of|party of|now|about|around|roughly|~)\s*(\d{2,4})\b(?!\s*(?:am|pm|:))/i);
  if (!m) return null;
  return Number(m[2] || m[1]);
}

export function parseDate(text = '', now = new Date()) {
  const m = String(text || '').match(MONTH_RE);
  if (!m) return null;
  const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
  const day = Number(m[2]);
  const year = m[3] ? Number(m[3]) : now.getUTCFullYear();
  let d = new Date(Date.UTC(year, mi, day));
  if (!m[3] && d < now) d = new Date(Date.UTC(year + 1, mi, day));
  // If the client named the weekday ("Thursday, April 15"), trust it for weekday-based minimums.
  const named = String(text).match(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i);
  const weekday = named ? ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(named[1].toLowerCase()) : d.getUTCDay();
  return { label: m[0].trim(), iso: d.toISOString().slice(0, 10), daysOut: Math.round((d - now) / 86400000), weekday, month: d.getUTCMonth() };
}

// Corporate events only for now. Anything else is flagged for the coordinator to handle personally.
export function detectType(text = '') {
  const t = text.toLowerCase();
  if (/\bwedding|rehearsal dinner|engagement party|mitzvah|birthday|anniversary party|bridal|baby shower/.test(t)) return 'other';
  return 'corporate';
}

function formatFrom(text = '') {
  const t = text.toLowerCase();
  if (/dinner|seated|plated/.test(t) && !/offsite|meeting|workshop|strategy/.test(t)) return 'seated dinner';
  if (/meeting|offsite|workshop|board|strategy|conference|session/.test(t)) return 'meeting';
  if (/cocktail|reception|happy hour|mixer|networking/.test(t)) return 'reception';
  if (/brunch|lunch|breakfast/.test(t)) return 'daytime meal';
  if (/screening|film|movie/.test(t)) return 'screening';
  return 'reception';
}

const SUITS = {
  meeting: /meeting/i, 'seated dinner': /dinner/i, reception: /reception|cocktail|happy/i,
  'daytime meal': /breakfast|brunch|lunch/i, screening: /meeting|parties/i,
};
function capFor(s, format) {
  const c = s.caps || {};
  if (format === 'reception') return c.reception ?? c.max;
  if (format === 'meeting' || format === 'screening') return c.theatre ?? c.seated ?? c.max;
  return c.seated ?? c.max;
}
const capText = (s) => s.capacity.join(', ');

export function suggestSpaces(guests, format, withDinner = false) {
  const g = guests || 40;
  const pool = KB.spaces.filter((s) => s.functions.some((f) => SUITS[format]?.test(f)) && (format !== 'screening' || s.id === 'screening'));
  const roomy = (s) => (capFor(s, format) >= g * 1.15 ? 0 : 1); // prefer a little headroom
  const fits = pool.filter((s) => capFor(s, format) >= g).sort((a, b) => roomy(a) - roomy(b) || capFor(a, format) - capFor(b, format));
  const out = fits.slice(0, 2).map((s, i) => ({
    space_id: s.id, name: s.name, capacity: capFor(s, format),
    reason: `${i === 0 ? 'Best fit' : 'Alternative'}: ${s.level}, ${s.sqft.toLocaleString('en-US')} sq ft, capacity ${capText(s)}.`,
  }));
  if (withDinner && format === 'meeting' && out[0]) {
    const dinner = KB.spaces.filter((s) => /dinner/i.test(s.functions.join(' ')) && capFor(s, 'seated dinner') >= g && s.id !== out[0].space_id)
      .sort((a, b) => capFor(a, 'seated dinner') - capFor(b, 'seated dinner'))[0];
    if (dinner && !out.find((x) => x.space_id === dinner.id)) out.push({ space_id: dinner.id, name: dinner.name, capacity: capFor(dinner, 'seated dinner'), reason: `For the dinner: seats ${capFor(dinner, 'seated dinner')}.` });
  }
  if (!out.length) { const b = spaceById('ballroom'); out.push({ space_id: b.id, name: b.name, capacity: b.caps.max, reason: 'Largest space in the Event Complex.' }); }
  return out;
}

const joinList = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`);

// Client answers are written in the first person ("our COO"). The guide speaks to the client,
// so never paste them unchanged: turn first-person wording into second person.
// Internal brief wording for the client's own phrases: "our COO" → "Client's COO".
export function clients(text = '') {
  return String(text)
    .replace(/(^|[.!?]\s+)(?:our|my)\b/gi, (m, p) => `${p}Client's`)
    .replace(/\b(?:our|my)\b/gi, "the client's")
    .replace(/\bus\b/g, 'the client');
}

export function yours(text = '') {
  return String(text || '').trim().replace(/\.$/, '')
    .replace(/\bI am\b/g, 'you are').replace(/\bI'm\b/gi, "you're").replace(/\bI've\b/gi, "you've").replace(/\bI'll\b/gi, "you'll")
    .replace(/\bwe're\b/gi, (m) => (m[0] === 'W' ? "You're" : "you're")).replace(/\bwe've\b/gi, (m) => (m[0] === 'W' ? "You've" : "you've"))
    .replace(/\bwe'll\b/gi, (m) => (m[0] === 'W' ? "You'll" : "you'll"))
    .replace(/\b(our|my)\b/g, 'your').replace(/\b(Our|My)\b/g, 'Your').replace(/\b(ours|mine)\b/gi, 'yours')
    .replace(/\bwe\b/g, 'you').replace(/\bWe\b/g, 'You').replace(/\bus\b/g, 'you').replace(/\bI\b/g, 'you');
}

export function mockTriage(inquiry, contact = {}) {
  const guests = parseGuests(inquiry);
  const date = parseDate(inquiry);
  const type = detectType(inquiry);
  const format = formatFrom(inquiry);
  const withDinner = /dinner/i.test(inquiry);
  const spaces = suggestSpaces(guests, format, withDinner);
  const isMember = !!contact.is_member || /\bI(?:'m| am) a member|\bmember\b/i.test(inquiry);
  const planner = /planner|agency|on behalf of|assistant to|\bEA\b|executive assistant|coordinator for/i.test(inquiry);
  const top = spaceById(spaces[0].space_id);

  const signals = [];
  signals.push(guests ? { label: 'Capacity', value: `${guests} guests fits ${top.name} (${capText(top)})`, tone: 'good' }
    : { label: 'Capacity', value: 'Guest count not stated. Ask.', tone: 'warn' });
  signals.push(isMember ? { label: 'Membership', value: 'Member: preferred event pricing applies', tone: 'good' }
    : { label: 'Membership', value: 'Non-member', tone: 'neutral' });
  if (date) {
    signals.push(date.daysOut < 21
      ? { label: 'Lead time', value: `${date.daysOut} days out. Short notice${isMember ? ', but a member' : '; be selective'}.`, tone: isMember ? 'warn' : 'bad' }
      : { label: 'Lead time', value: `${date.daysOut} days out`, tone: 'good' });
  } else signals.push({ label: 'Lead time', value: 'No date given. Ask for options.', tone: 'warn' });
  const min = date ? minimumFor(top, date.weekday) : null;
  if (min) signals.push({ label: 'Minimum', value: `${top.name} on a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.weekday]}: ${money(min.amount)} minimum (food, beverage and rental)`, tone: 'neutral' });
  const budgetTxt = (inquiry.match(/\$\s?(\d[\d,.]*)\s*(k)?/i) || []);
  const budgetNum = budgetTxt[1] ? Number(budgetTxt[1].replace(/,/g, '')) * (budgetTxt[2] ? 1000 : 1) : null;
  const lowestMin = top.minimums.length ? Math.min(...top.minimums.map((m) => m.amount)) : null;
  if (budgetNum && lowestMin && budgetNum < (min?.amount || lowestMin)) {
    signals.push({ label: 'Budget', value: `Stated budget ${money(budgetNum)} is below the ${top.name} minimum (${money(min?.amount || lowestMin)})`, tone: 'bad' });
  }
  if (planner) signals.push({ label: 'Who is asking', value: 'Assistant or professional planner', tone: 'neutral' });
  if (type !== 'corporate') signals.push({ label: 'Event type', value: 'Not a corporate event. The concierge covers corporate events for now; handle personally.', tone: 'warn' });

  const bad = signals.filter((s) => s.tone === 'bad').length;
  const warn = signals.filter((s) => s.tone === 'warn').length;
  const fit = bad ? 'Review before pursuing' : warn > 1 ? 'Good fit, a few things to ask' : 'Strong fit';

  const missing = [];
  if (!guests) missing.push('your approximate guest count');
  if (!date) missing.push('the dates you are considering');
  missing.push('a rough outline of the agenda');
  if (!/budget|\$/.test(inquiry)) missing.push('whether you are working to a budget');

  const first = (contact.name || 'there').split(' ')[0];
  const reply = `Hi ${first},

Thank you so much for reaching out to Fitler Club about your event${guests ? ` for ${guests}` : ''}. I'd love to help bring it together.

From what you've shared, ${top.name} comes to mind first (${capText(top)}).${spaces[1] ? ` ${spaces[1].name} could also work well, depending on the format.` : ''}${date ? ` I'll check our calendar for ${date.label} and come back to you with options.` : ''}

So I can put together the right proposal, could you share ${joinList(missing.slice(0, 3))}?

I'd also love to show you the club in person. Would a 30-minute tour sometime next week work for you?

Warm regards,
Fitler Club Events`;

  return {
    extracted: {
      event_type: type, guests, date: date?.label || null, date_iso: date?.iso || null,
      format, is_member: isMember, planner, budget: (inquiry.match(/\$\s?\d[\d,]*k?/i) || [null])[0],
    },
    spaces, signals, fit, missing, reply_draft: reply,
  };
}

const list = (arr) => (arr || []).filter(Boolean);
const asArr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const menuById = (id) => KB.menus.find((m) => m.id === id);

// Parking and arrival: one wording, from Know Before You Go, used by the guide, briefing and BEO.
export function parkingPlan() {
  return `Rideshare drop-off at the Garden entrance (continue down Ludlow Street); valet drop-off, if booked, at the corner at the bottom of the street; nearby parking at ${KB.arrival.garages.join('; ')}`;
}

// Meals for the day, from the client's answers and agenda. Lunch has no menu yet: say so, never invent one.
export function mealsFor(a, month) {
  const text = `${a.agenda || ''} ${asArr(a.format).join(' ')} ${a.timing || ''} ${a.fnb || ''}`.toLowerCase();
  const fullDay = /full day|multi/.test(a.timing || '');
  const meals = [];
  if (/breakfast|morning|coffee|continental/.test(text) || fullDay) meals.push({ meal: 'Breakfast', ...pick(menuById('continental')) });
  if (/lunch|midday/.test(text) || fullDay) meals.push({ meal: 'Lunch', menu_id: null, name: 'Menu to be confirmed with your coordinator', price: null, unit: null });
  if (/cocktail|reception|drinks|networking|hors|passed|stations/.test(text)) meals.push({ meal: 'Reception', ...pick(menuById('passed1')) });
  if (/dinner|plated|buffet/.test(text)) {
    const buffet = /buffet/.test(text);
    const m = buffet ? menuById(month != null && month >= 2 && month <= 7 ? 'buffet_ss' : 'buffet_fw') : menuById('plated');
    meals.push({ meal: 'Dinner', ...pick(m) });
  }
  if (!meals.length) meals.push(/evening/.test(text) ? { meal: 'Reception', ...pick(menuById('passed1')) } : { meal: 'Breakfast', ...pick(menuById('continental')) });
  return meals;
}
function pick(m) { return { menu_id: m.id, name: m.name, price: m.price, unit: m.unit, note: m.note || null }; }

export function barFor(a, hours) {
  const premium = /premium|full/i.test(a.bar || '');
  const none = /no bar|none/i.test(a.bar || '');
  if (none) return null;
  const b = KB.bar.find((x) => x.id === (premium ? 'premium' : 'deluxe'));
  const h = Math.max(1, hours || 3);
  return { id: b.id, name: b.name, hours: h, perPerson: b.firstHour + b.addlHour * (h - 1), firstHour: b.firstHour, addlHour: b.addlHour };
}

const dinnerSetupFor = (space) => (space.id === 'ballroom' ? 'rounds' : ['founders', 'chefs'].includes(space.id) ? 'one table' : 'seated dinner');
// One setup wording, shared by the guide and the BEO. Dinner moves to a dinner room if the main room doesn't host dinners.
function setupFor(space, format, hasDinner, dinnerSpace) {
  const meetingSetup = space.caps.theatre ? 'Theater style' : 'Conference seating';
  if (format === 'meeting') {
    if (!hasDinner) return meetingSetup;
    return dinnerSpace.id === space.id ? `${meetingSetup} for sessions; ${dinnerSetupFor(space)} for dinner` : `${meetingSetup} for sessions; dinner in ${dinnerSpace.name} (${dinnerSetupFor(dinnerSpace)})`;
  }
  if (format === 'seated dinner') return dinnerSetupFor(space).replace(/^./, (c) => c.toUpperCase());
  return 'Reception with high-top tables';
}

function runFor(meals, space, fullDay, evening, format, agenda = '', dinnerSpace = null) {
  const dinnerAt = dinnerSpace && dinnerSpace.id !== space.id ? ` in ${dinnerSpace.name}` : '';
  if (fullDay) {
    return list([
      meals.some((m) => m.meal === 'Breakfast') ? '8:30 — Arrival and Continental Breakfast' : '8:30 — Arrival',
      `9:00 — Opening session in ${space.name}`, '10:30 — Break',
      meals.some((m) => m.meal === 'Lunch') ? '12:30 — Lunch' : null,
      '1:30 — Afternoon sessions', '4:30 — Wrap-up',
      meals.some((m) => m.meal === 'Reception') ? "6:00 — Reception with passed hors d'oeuvres" : null,
      meals.some((m) => m.meal === 'Dinner') ? `7:00 — Dinner${dinnerAt}` : null,
    ]);
  }
  if (evening) {
    return list([
      meals.some((m) => m.meal === 'Reception') ? "6:00 — Reception with passed hors d'oeuvres" : '6:00 — Guests arrive',
      meals.some((m) => m.meal === 'Dinner') ? `7:00 — Dinner${dinnerAt}` : null,
      /remark|speech|toast|keynote|presentation|address/i.test(agenda) ? '8:15 — Remarks' : null,
      '9:30 — Close',
    ]);
  }
  return list([
    meals.some((m) => m.meal === 'Breakfast') ? '8:30 — Arrival and Continental Breakfast' : '9:00 — Arrival',
    `9:00 — ${format === 'meeting' ? 'Meeting' : 'Program'} in ${space.name}`,
    meals.some((m) => m.meal === 'Lunch') ? '12:30 — Lunch' : null,
    '1:30 — Close',
  ]);
}

export function withMeridiem(time, evening) {
  if (/am|pm/i.test(time)) return time;
  const h = Number(String(time).split(':')[0]);
  return `${time} ${evening || h === 12 || (h >= 1 && h <= 5) ? 'PM' : 'AM'}`;
}

// Re-time an existing BEO menu after the run of show changes.
export function retimeMenu(menu, timeline) {
  if (!menu?.items) return menu;
  const meals = menu.items.map((i) => ({ meal: i.meal, name: i.selection, price: i.price, unit: i.unit }));
  return { ...menu, ...beoMenu(meals, timeline, menu.courses), notes: menu.notes };
}

// Attach times from the run of show to each meal, so the BEO menu lists every meal service.
export function beoMenu(meals, timeline, courses) {
  const find = (re) => (timeline || []).find((t) => re.test(t.item))?.time || '';
  const items = meals.map((m) => ({
    meal: m.meal, selection: m.name, time: find(m.meal === 'Breakfast' ? /breakfast|coffee|arriv/i : m.meal === 'Lunch' ? /lunch/i : m.meal === 'Reception' ? /reception|cocktail|drinks|hors/i : /dinner/i),
    price: m.price, unit: m.unit,
  }));
  const dinner = meals.find((m) => m.meal === 'Dinner');
  return { style: meals.map((m) => m.meal).join(', '), items, ...(courses ? { courses } : {}), notes: dinner?.note || '' };
}

export function mockGuide(event, coordinator = 'the Fitler Club Events Team') {
  const a = event.intake?.answers || {};
  const guests = Number(a.guests) || event.triage?.extracted?.guests || 40;
  const formats = asArr(a.format);
  const timing = a.timing || '';
  const fullDay = /full day|multi/i.test(timing);
  const evening = /evening/i.test(timing);
  const format = formats.some((f) => /meeting|breakout/i.test(f)) ? 'meeting'
    : formats.some((f) => /dinner/i.test(f)) ? 'seated dinner' : 'reception';
  const date = parseDate(a.date || event.triage?.extracted?.date || '');
  const meals = mealsFor(a, date?.month);
  const hasDinner = meals.some((m) => m.meal === 'Dinner');
  const chosen = spaceById(a.space_id);
  const triSpaces = [...(chosen ? [{ space_id: chosen.id, name: chosen.name, capacity: chosen.caps.max, reason: 'Chosen by the client' }] : []), ...(event.triage?.spaces?.filter((s) => spaceById(s.space_id) && s.space_id !== chosen?.id) || [])];
  const spaces = triSpaces.length ? triSpaces : suggestSpaces(guests, format, hasDinner);
  const space = spaceById(spaces[0].space_id) || spaceById('ballroom');
  const hostsDinner = (s) => s && s.functions.some((f) => /dinner/i.test(f)) && (s.caps.seated ?? s.caps.max) >= guests;
  const dinnerSpace = !hasDinner ? null : hostsDinner(space) ? space
    : spaceById(spaces.find((x) => /^For the dinner/.test(x.reason || ''))?.space_id) || suggestSpaces(guests, 'seated dinner').map((x) => spaceById(x.space_id)).find(hostsDinner) || spaceById('ballroom');
  const autoSetup = setupFor(space, format, hasDinner, dinnerSpace || space);
  const setup = setupWithLayout(autoSetup, a.layout);
  const bar = barFor(a, fullDay ? 2 : 3);
  const AV_MATCH = { screen: /screen|projector/i, mics: /micro/i, podium: /podium/i, stream: /livestream|hybrid/i, tech: /technician/i };
  const avItems = KB.av.filter((v) => asArr(a.av).some((x) => AV_MATCH[v.id]?.test(x)));
  const diet = asArr(a.dietary).filter((x) => !/none/i.test(x));
  const parking = parkingPlan();
  const run = runFor(meals, space, fullDay, evening, format, `${a.agenda || ''} ${asArr(a.format).join(' ')}`, dinnerSpace);
  // "our COO" becomes "your COO"; a bare role ("Managing partner") becomes "your approvers (Managing partner)".
  const approverText = a.approvers ? yours(a.approvers) : '';
  const sentence = /\b(approve|approves|sign|signs|signing|needs?|will|must|decides?|reviews?)\b/i.test(approverText);
  const approvers = !approverText ? '' : sentence ? `your approvers (${approverText})` : /^\s*your\b/i.test(approverText) ? approverText : `your approvers (${approverText})`;
  const min = minimumFor(space, date?.weekday);

  const decisions = list([
    hasDinner && meals.find((m) => m.meal === 'Dinner').menu_id === 'plated' ? 'Choose your appetizer, two entrées and dessert for the plated dinner' : hasDinner ? 'Confirm your dinner menu with our culinary team' : null,
    hasDinner && guests >= 75 && meals.find((m) => m.meal === 'Dinner').menu_id === 'plated' ? 'Share entrée counts (required for 75 guests or more)' : null,
    'Confirm your final guest count with your coordinator',
    diet.length ? 'Share final counts for each dietary need' : 'Tell us about any dietary needs as RSVPs come in',
    avItems.length ? 'Confirm AV needs and send any presentation files' : null,
    approvers ? `Get sign-off from ${approvers}` : null,
  ]).map((text, i) => ({ id: `d${i + 1}`, text }));

  const options = KB.addons
    .filter((x) => x.id !== 'rooms' || /yes|possibly/i.test(a.rooms || ''))
    .filter((x) => x.id !== 'premium' || bar?.id !== 'premium')
    .map((x) => ({ id: x.id, name: x.name, category: x.category, price: x.price, unit: x.unit, note: x.note || null }));

  const name = event.contact?.name?.split(' ')[0] || 'there';
  const guide = {
    title: event.title || 'Your event at Fitler Club',
    intro: `Hi ${name}, congratulations on booking with us. This guide brings together everything you shared, so you and anyone who signs off can see the plan in one place. ${coordinator.charAt(0).toUpperCase() + coordinator.slice(1)} will keep it up to date with you.`,
    space: { id: space.id, name: space.name, setup },
    sections: [
      { id: 'glance', heading: 'Your event at a glance', body: a.occasion ? yours(a.occasion) : '', items: list([
        `Date: ${a.date || 'to be confirmed with your coordinator'}`,
        `Guests: ${guests}`,
        timing ? `Timing: ${timing}` : null,
        formats.length ? `Format: ${formats.join(', ')}` : null,
      ]) },
      { id: 'spaces', heading: 'Your space', body: space.tagline || '', items: list([
        `${space.name}, ${space.level}: ${space.sqft.toLocaleString('en-US')} sq ft${space.sqftNote ? ` ${space.sqftNote}` : ''}`,
        `Capacity: ${capText(space)}`,
        `Proposed setup: ${setup}`,
        dinnerSpace && dinnerSpace.id !== space.id ? `${dinnerSpace.name}, ${dinnerSpace.level}: ${dinnerSpace.sqft.toLocaleString('en-US')} sq ft, capacity ${capText(dinnerSpace)}` : null,
        space.note || null,
      ]) },
      { id: 'run', heading: 'Suggested run of show', body: 'A starting point to react to. We will refine the timings together.', items: run },
      { id: 'fnb', heading: 'Food & beverage', body: 'From Fitler Club\'s event menus. Listed prices are per person; taxes and service charge are confirmed in your proposal.', items: list([
        ...meals.map((m) => `${m.meal}: ${m.name}${m.price != null ? ` (${priceText(m.price, m.unit)})` : ''}`),
        bar ? `Bar: ${bar.name}, ${bar.hours} hours (${money(bar.firstHour)} per person first hour, +${money(bar.addlHour)} per person each additional hour; tax & service charge additional)` : null,
        ...meals.filter((m) => m.note).map((m) => m.note),
      ]) },
      { id: 'dietary', heading: 'Dietary needs', body: KB.dietaryNote,
        items: diet.length ? list([...diet, a.dietary_detail ? `Counts so far: ${yours(a.dietary_detail)}` : null]) : ['None noted yet'] },
      { id: 'av', heading: 'AV', body: KB.avNote, items: avItems.length ? avItems.map((v) => v.name) : ['No AV requested so far. It is easy to add later.'] },
      { id: 'arrival', heading: 'Getting here', body: KB.arrival.summary, items: list([
        `Nearby parking: ${KB.arrival.garages.join('; ')}`,
        /yes|possibly/i.test(a.rooms || '') ? `Fitler Club has ${KB.hotel.rooms} hotel rooms (${KB.hotel.mix}). ${KB.hotel.note}` : null,
      ]) },
      { id: 'policies', heading: 'Good to know', body: '', items: list([
        min && min.amount ? `${space.name} has a ${money(min.amount)} minimum on ${min.label === 'Any day' ? 'any day' : min.label}. ${KB.minimumNote}` : null,
        KB.confirmedByCoordinator,
        event.contact?.is_member ? KB.membership : null,
      ]) },
    ],
    decisions,
    next_steps: [
      { owner: 'Fitler Club', text: 'Confirm the details above with you and share your event order' },
      { owner: 'You', text: approvers ? `Share this guide with ${approvers}` : 'Share this guide with anyone who needs to weigh in' },
      { owner: 'You', text: 'Tick any extras you are curious about and send us your questions' },
      { owner: 'Fitler Club', text: hasDinner ? 'Set up your menu conversation with our culinary team' : 'Walk through the final timings with you' },
    ],
    options,
  };

  const timeline = run.map((r) => { const [time, ...rest] = r.split(' — '); return rest.length ? { time, item: rest.join(' — ') } : { time: '', item: r }; });
  const dietCounts = diet.map((d) => {
    const m = (a.dietary_detail || '').match(new RegExp(`(\\d+)\\s*${d.split(/[ -]/)[0]}`, 'i'));
    return { need: d, count: m ? Number(m[1]) : null };
  });
  const beo = {
    event_name: event.title || 'Event', date: a.date || 'TBC', guest_count: guests, space: space.name, ...(dinnerSpace && dinnerSpace.id !== space.id ? { dinner_space: dinnerSpace.name } : {}), setup,
    start_time: timeline[0]?.time ? withMeridiem(timeline[0].time, evening) : 'TBC',
    timeline,
    menu: beoMenu(meals, timeline, a.courses && Object.keys(a.courses).length ? a.courses : undefined),
    dietary: dietCounts, bar: bar ? `${bar.name}, ${bar.hours} hours` : 'No bar', av: avItems.map((v) => v.name),
    parking, notes: a.anything ? yours(a.anything) : '',
  };
  const brief = {
    event_type: 'corporate', guest_count: guests, date_window: a.date || 'Not stated', space: space.name, setup,
    meals: beo.menu.items.map((m) => `${m.meal}: ${m.selection}`).join('; '), bar: beo.bar,
    dietary: diet.length ? `${diet.join(', ')}${a.dietary_detail ? ` (${a.dietary_detail})` : ''}` : 'None noted',
    av_needs: beo.av.join(', ') || 'None', ...(asArr(a.extras).length ? { extras: asArr(a.extras).join(', ') } : {}), timeline: run.join(' | '),
    guest_arrival: a.arrival || 'Not stated', parking,
    approvers: a.approvers ? clients(a.approvers) : 'Not stated', budget: a.budget || 'Not stated', client_notes: a.anything ? clients(a.anything) : '',
    open_questions: list([!a.date ? 'Date options' : null, meals.some((m) => m.price == null) ? 'Lunch menu' : null, 'Final dietary counts']).join('; '),
  };
  return { guide, brief, beo };
}

const DIET_WORDS = { vegan: 'Vegan', vegetarian: 'Vegetarian', gluten: 'Gluten-free', nut: 'Nut allergy', dairy: 'Dairy-free', shellfish: 'Shellfish allergy' };

export function mockChangeCheck(beo = {}, text = '') {
  const mismatches = [];
  const t = text.toLowerCase();
  const g = parseGuests(text);
  if (g && beo.guest_count && g !== Number(beo.guest_count)) {
    const diff = g - beo.guest_count;
    mismatches.push({ field: 'Guest count', current: String(beo.guest_count), requested: String(g), departments: ['Kitchen', 'Staffing', 'Setup'],
      severity: Math.abs(diff) / beo.guest_count > 0.1 ? 'high' : 'medium',
      note: `${diff > 0 ? '+' : ''}${diff} guests changes covers and staffing${diff > 0 ? ', and may change the layout' : ''}.` });
    const space = KB.spaces.find((s) => s.name === beo.space);
    const max = space?.caps?.max;
    if (max && g > max) mismatches.push({ field: 'Space capacity', current: `${beo.space} (max ${max})`, requested: `${g} guests`, departments: ['Coordinator'], severity: 'high', note: 'Exceeds the stated capacity. Coordinator to discuss options.' });
  }
  const dietRe = /(\d+)\s*(?:of (?:them|us|the guests)\s*(?:are|is)?\s*|guests?\s*(?:are|who are)?\s*)?(vegan|vegetarian|gluten[- ]?free|nut|dairy[- ]?free|shellfish)/gi;
  let m;
  while ((m = dietRe.exec(text))) {
    const key = Object.keys(DIET_WORDS).find((k) => m[2].toLowerCase().startsWith(k));
    const need = DIET_WORDS[key];
    const cur = (beo.dietary || []).find((d) => d.need === need);
    if (!cur || Number(cur.count) !== Number(m[1])) {
      mismatches.push({ field: `Dietary: ${need}`, current: cur ? (cur.count != null ? String(cur.count) : 'noted, no count') : 'not on BEO',
        requested: m[1], departments: ['Kitchen'], severity: 'high', note: 'Kitchen prep and plating counts change.' });
    }
  }
  const tm = text.match(/(?:start|begin|push|move|arriv|kick ?off)[^.!?\n]{0,30}?(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
  if (tm) {
    const seg = (text.slice(Math.max(0, tm.index - 20), tm.index + tm[0].length).match(/dinner|lunch|reception|cocktail|breakfast|drinks/i) || [])[0];
    const entry = seg && (beo.timeline || []).find((x) => x.item.toLowerCase().includes(seg.toLowerCase()));
    const current = entry ? `${entry.time}${/am|pm/i.test(entry.time) ? '' : ' PM'}` : beo.start_time;
    const norm = (s) => String(s || '').replace(/\s|pm|am/gi, '');
    if (current && norm(tm[1]) !== norm(current)) {
      mismatches.push({ field: entry ? `${seg[0].toUpperCase() + seg.slice(1).toLowerCase()} start time` : 'Start time', current, requested: tm[1].toUpperCase().replace(/\s*(AM|PM)$/, ' $1'),
        departments: ['Kitchen', 'AV', 'Staffing'], severity: 'medium', note: 'Shifts service timing, AV call time and staff shifts.' });
    }
  }
  const avWords = { mic: 'Wireless microphones', microphone: 'Wireless microphones', projector: 'Projector & screen', screen: 'Projector & screen', livestream: 'Livestream / hybrid package', zoom: 'Livestream / hybrid package', podium: 'Podium with microphone' };
  const avAsked = [...new Set(Object.keys(avWords).filter((w) => new RegExp(`\\b${w}s?\\b`, 'i').test(text)).map((w) => avWords[w]))];
  for (const item of avAsked) {
    const onBeo = (beo.av || []).some((x) => x.toLowerCase().includes(item.split(/[ /]/)[0].toLowerCase()));
    if (!onBeo) mismatches.push({ field: 'AV', current: (beo.av || []).join(', ') || 'none', requested: `Add ${item}`, departments: ['AV'], severity: 'medium', note: 'Not on the current BEO.' });
  }
  const setupWords = { rounds: 'Rounds', 'long table': 'One long table', theater: 'Theater style', theatre: 'Theater style', classroom: 'Classroom', reception: 'Reception with high-top tables' };
  for (const [w, label] of Object.entries(setupWords)) {
    if (new RegExp(`\\b${w}\\b`, 'i').test(t) && /setup|set up|layout|seating|switch|instead/i.test(t) && !String(beo.setup || '').toLowerCase().includes(w.split(' ')[0])) {
      mismatches.push({ field: 'Room setup', current: beo.setup, requested: label, departments: ['Setup', 'Staffing'], severity: 'medium', note: 'Floor plan and setup crew instructions change.' });
      break;
    }
  }
  const d = parseDate(text);
  if (d && /move|change|switch|instead|reschedul/i.test(text)) mismatches.push({ field: 'Event date', current: beo.date, requested: d.label, departments: ['Coordinator'], severity: 'high', note: 'Date changes need a manual availability check.' });

  const summary = mismatches.length
    ? `${mismatches.length} difference${mismatches.length > 1 ? 's' : ''} between this message and the current BEO.`
    : 'No differences from the current BEO detected.';
  const suggested = mismatches.length
    ? `Thank you for the update! I've noted the changes to ${joinList([...new Set(mismatches.map((x) => x.field.replace(/^Dietary: (.*)/, (_, n) => `${n.toLowerCase()} count`).replace(/^AV$/, 'AV needs').replace(/^(?!AV)(.)/, (c) => c.toLowerCase())))])}. I'll review it with our kitchen and operations team and confirm the updated details with you.`
    : 'Thank you for the note! Everything you mentioned matches the current plan.';
  return { summary, mismatches, suggested_reply: suggested };
}

export function mockFaq(question = '') {
  const q = question.toLowerCase();
  const pick2 = (id) => KB.faqs.find((f) => f.id === id);
  let f = null;
  if (/park|valet|garage|rideshare|uber|lyft|get there|getting there|entrance|address|drive|driving/.test(q)) f = pick2('access');
  else if (/price|cost|how much|budget|minimum|expensive/.test(q)) return { answer: `Fitler Club's listed menu and bar prices appear in your guide, labelled per person. Each room has its own rental fee and, for some rooms, a minimum that includes food, beverage and rental. Your proposal confirms pricing.`, answered: true, source: 'Private events deck' };
  else if (/layout|setup|set up|seat|table|capacity|fit|room|space/.test(q)) f = pick2('layouts');
  else if (/menu|diet|vegan|vegetarian|allerg|gluten|food/.test(q)) f = pick2('dietary');
  else if (/cancel|refund|deposit|guarantee|count due/.test(q)) f = pick2('cancellation');
  else if (/\bav\b|audio|mic|projector|screen|sound|livestream|zoom|presentation/.test(q)) f = pick2('av');
  if (f) return { answer: f.a, answered: true, source: `FAQ: ${f.q}` };
  return { answer: "That's a great question for your coordinator. I've passed it along so they can answer you personally.", answered: false };
}

// Draft plan for coordinators at any stage. Uses the current guide when there is one; before the client
// has answered, it builds a plan from the inquiry (format, guests, date, suggested room). Never shared.
export function draftPlan(event) {
  if (event.guide) return { guide: event.guide, basis: event.status === 'guide_shared' ? 'Shared guide' : 'Guide in review (not yet shared)' };
  const sent = Object.entries(event.intake?.modules || {}).filter(([, m]) => m?.pending || m?.confirmed);
  if (sent.length) {
    const merged = Object.assign({}, ...sent.map(([, m]) => m.confirmed || {}), ...sent.map(([, m]) => m.pending || {}));
    const plan = mockGuide({ ...event, intake: { answers: merged } });
    return { guide: { ...plan.guide, intro: 'Draft plan from the modules the client has sent so far. Selections not yet confirmed are included for discussion.' }, basis: `Client modules sent so far (${sent.length} of 4)` };
  }
  const x = event.triage?.extracted || {};
  const text = String(event.inquiry_text || '').toLowerCase();
  const dinner = /dinner|plated/.test(text);
  const format = x.format === 'meeting' ? ['Meeting / workshop', ...(dinner ? ['Seated dinner'] : [])]
    : x.format === 'seated dinner' ? ['Seated dinner'] : ['Cocktail reception', ...(/remarks|presentation|speech/.test(text) ? ['Presentations or keynote'] : [])];
  const what = (event.title || '').split(' · ')[1] || 'Event';
  const answers = {
    occasion: `${what} for ${event.contact?.company || 'the client'}.`,
    date: x.date || '', guests: x.guests || '',
    timing: x.format === 'meeting' ? (dinner ? 'Full day' : 'Breakfast / morning') : 'Evening',
    format,
    fnb: x.format === 'reception' ? "Passed hors d'oeuvres & stations" : dinner || x.format === 'seated dinner' ? 'Plated dinner' : 'Continental breakfast',
    bar: x.format === 'meeting' && !dinner ? 'No bar' : 'Deluxe hosted bar',
  };
  const plan = mockGuide({ ...event, intake: { answers } });
  return { guide: { ...plan.guide, intro: 'Draft plan from the inquiry, before the client has completed the concierge. Rooms, menus and timings are suggestions for discussion.' }, basis: 'Inquiry only (client has not completed the concierge)' };
}
