// The client side as four guided modules (Dhawal, Dec 7): Space and layout, Menus and bar,
// Enhancements and AV, and Logistics and timeline. The client sends each module to the coordinator;
// every selection and change goes to the change log, and nothing shows as confirmed until the
// coordinator confirms it. Options come only from Fitler Club's own files (shared/kb.js).
import { KB, spaceById } from './kb.js';
import { intakeQuestions } from './intake.js';

const Q = Object.fromEntries(intakeQuestions().map((q) => [q.id, q]));
const opts = (id) => Q[id]?.options || [];

export const LAYOUTS = ['Rounds', 'Theater style', 'Conference seating', 'Reception with high-top tables', 'One table'];

export const MODULES = [
  { id: 'space', title: 'Space and layout', blurb: 'Your room, layout, date and guest count.', fields: [
    { key: 'occasion', label: 'What the event is for', type: 'text', placeholder: Q.occasion?.placeholder },
    { key: 'date', label: 'Event date', type: 'text', placeholder: Q.date?.placeholder },
    { key: 'guests', label: 'Guest count', type: 'number', placeholder: '60' },
    { key: 'timing', label: 'Time of day', type: 'chips', options: opts('timing') },
    { key: 'format', label: 'Formats', type: 'multi', options: opts('format') },
    { key: 'space_id', label: 'Room', type: 'room' },
    { key: 'layout', label: 'Layout', type: 'chips', options: LAYOUTS },
  ] },
  { id: 'menus', title: 'Menus and bar', blurb: "Dining, courses and bar from Fitler Club's event menus.", fields: [
    { key: 'fnb', label: 'Dining style', type: 'chips', options: opts('fnb') },
    { key: 'courses', label: 'Plated dinner courses', type: 'courses', showIf: (v) => v.fnb === 'Plated dinner' },
    { key: 'bar', label: 'Bar', type: 'chips', options: opts('bar') },
    { key: 'dietary', label: 'Dietary needs', type: 'multi', options: opts('dietary') },
    { key: 'dietary_detail', label: 'Guests for each need', type: 'text', optional: true, placeholder: Q.dietary_detail?.placeholder },
  ] },
  { id: 'enhancements', title: 'Enhancements and AV', blurb: 'AV, extras from the menus, and branding.', fields: [
    { key: 'av', label: 'AV', type: 'multi', options: KB.av.map((a) => a.name), optional: true },
    { key: 'extras', label: 'Extras to consider', type: 'extras', optional: true },
    { key: 'branding', label: 'Branding on site', type: 'chips', options: opts('branding') },
  ] },
  { id: 'logistics', title: 'Logistics and timeline', blurb: 'Your timeline, arrival, rooms and sign-off.', fields: [
    { key: 'agenda', label: 'Timeline', type: 'longtext', placeholder: Q.agenda?.placeholder },
    { key: 'arrival', label: 'How most guests arrive', type: 'chips', options: opts('arrival') },
    { key: 'rooms', label: 'Hotel rooms', type: 'chips', options: opts('rooms') },
    { key: 'approvers', label: 'Who signs off', type: 'text', placeholder: Q.approvers?.placeholder },
    { key: 'anything', label: 'Anything else', type: 'longtext', optional: true, placeholder: Q.anything?.placeholder },
  ] },
];
export const moduleById = (id) => MODULES.find((m) => m.id === id);

// Map change-log fields from the older change page and pasted emails onto a module.
export function moduleOfField(field = '') {
  if (/^guest count|room setup|^room$|^layout|^event date|^date/i.test(field)) return 'space';
  if (/^menu|dietary|^bar/i.test(field)) return 'menus';
  if (/^av\b|extras|branding/i.test(field)) return 'enhancements';
  return 'logistics';
}

const AV_NAMES = { screen: /screen|projector/i, mics: /micro/i, podium: /podium/i, stream: /livestream|hybrid/i, tech: /technician/i };
const avNames = (list = []) => KB.av.filter((a) => [].concat(list).some((x) => AV_NAMES[a.id]?.test(x))).map((a) => a.name);
const LAYOUT_OF = (setup = '') => (/theater|theatre/i.test(setup) ? 'Theater style' : /conference/i.test(setup) ? 'Conference seating' : /high-top|reception/i.test(setup) ? 'Reception with high-top tables' : /one table/i.test(setup) ? 'One table' : /rounds/i.test(setup) ? 'Rounds' : '');

// Module values for an event planned before modules existed (Halvorsen, Keystone): from its answers,
// with the space, layout, guests, courses and AV taken from the coordinator's BEO draft.
export function valuesFromEvent(e) {
  const a = e.intake?.answers || {};
  const beo = e.beo || {};
  return {
    space: { occasion: a.occasion || '', date: a.date || beo.date || '', guests: beo.guest_count ?? a.guests ?? '', timing: a.timing || '', format: [].concat(a.format || []),
      space_id: e.guide?.space?.id || a.space_id || '', layout: a.layout || LAYOUT_OF(beo.setup || e.guide?.space?.setup) },
    menus: { fnb: a.fnb || '', courses: beo.menu?.courses || a.courses || {}, bar: a.bar || '', dietary: [].concat(a.dietary || []), dietary_detail: a.dietary_detail || '' },
    enhancements: { av: beo.av?.length ? beo.av : avNames(a.av), extras: [].concat(a.extras || []), branding: a.branding || '' },
    logistics: { agenda: a.agenda || '', arrival: a.arrival || '', rooms: a.rooms || '', approvers: a.approvers || '', anything: a.anything || '' },
  };
}

// Flatten all module values into the concierge answers the planning engine already uses.
export function answersFromModules(values = {}) {
  return { ...(values.space || {}), ...(values.menus || {}), ...(values.enhancements || {}), ...(values.logistics || {}) };
}

export const show = (field, v) => {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '—';
  if (field.type === 'room') return spaceById(v)?.name || String(v);
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
};

// Change-log rows for one module: every field that differs, with before and after.
export function diffModule(moduleId, before = {}, after = {}) {
  const m = moduleById(moduleId);
  const rows = [];
  for (const f of m.fields) {
    if (f.type === 'courses') {
      for (const c of KB.courseOrder) {
        const b = (before.courses || {})[c] || '', a = (after.courses || {})[c] || '';
        if (a !== b && (a || b)) rows.push({ field: `Menu: ${c}`, current: b || '—', requested: a || '—' });
      }
      continue;
    }
    const b = show(f, before[f.key]), a = show(f, after[f.key]);
    if (a !== b) rows.push({ field: f.key === 'guests' ? 'Guest count' : f.label, current: b, requested: f.key === 'guests' ? String(after.guests) : a });
  }
  return rows;
}

// Which fields must be filled before a module can go to the coordinator.
export function missingFields(moduleId, v = {}) {
  return moduleById(moduleId).fields.filter((f) => !f.optional && f.type !== 'courses' && (!f.showIf || f.showIf(v)) && show(f, v[f.key]) === '—').map((f) => f.label);
}

// Put the client's chosen layout into a setup line, keeping the dinner part ("…; one table for dinner").
export function setupWithLayout(setup = '', layout = '') {
  if (!layout) return setup;
  const [first, ...rest] = String(setup).split(';');
  const suffix = / for sessions$/i.test(first.trim()) ? ' for sessions' : '';
  return layout + suffix + (rest.length ? `;${rest.join(';')}` : '');
}
