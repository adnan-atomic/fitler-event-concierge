// Demo seed data: four fictional corporate events at different stages of the workflow.
// Rooms, menus and prices come from Fitler Club's own files (shared/kb.js); clients are fictional.
import { mockTriage, mockGuide } from './mock.js';

const ago = (days, hours = 0) => new Date(Date.now() - (days * 24 + hours) * 3600000).toISOString();

export function seedEvents() {
  const events = [];
  const requests = [];
  const activity = [];
  const log = (event_id, actor, action, detail, created_at) => activity.push({ id: activity.length + 1, event_id, actor, action, detail: detail || null, created_at });
  const booked = (id, d) => {
    log(id, 'ai', 'Inquiry triaged; reply drafted', null, ago(d + 8));
    log(id, 'coordinator', 'Reply sent to client', null, ago(d + 8));
    log(id, 'coordinator', 'Proposal sent; client told about the planning concierge', null, ago(d + 5));
    log(id, 'coordinator', 'Booking confirmed; client access to the planning concierge opened', null, ago(d + 3));
    log(id, 'client', 'Concierge intake completed', null, ago(d + 2));
    log(id, 'ai', 'Planning guide, brief and BEO drafted', null, ago(d + 2));
    log(id, 'coordinator', 'Guide reviewed (0 guardrail flags) and shared', null, ago(d + 1));
  };

  // 1. Leadership offsite: booked, guide shared, with an open client question.
  const e1Contact = { name: 'Priya Shah', email: 'priya.shah@example.com', company: 'Halvorsen Capital', is_member: false };
  const e1Inquiry = "Hi, I'm Chief of Staff at Halvorsen Capital. We're planning a leadership offsite for about 35 people on March 11: strategy sessions during the day and a dinner in the evening. Could you share options?";
  const e1 = {
    id: '11111111-1111-4111-8111-111111111111', created_at: ago(9), updated_at: ago(1), status: 'guide_shared',
    client_token: 'demo-halvorsen-7k2m', title: 'Halvorsen Capital · Leadership offsite', event_type: 'corporate',
    contact: e1Contact, inquiry_text: e1Inquiry, triage: mockTriage(e1Inquiry, e1Contact), reply_draft: null,
    intake: { submitted_at: ago(2), answers: {
      occasion: "Annual leadership offsite for Halvorsen Capital's senior team, with a dinner on the first evening.",
      date: 'Thursday, March 11', guests: 36, timing: 'Full day',
      format: ['Meeting / workshop', 'Presentations or keynote', 'Breakout sessions', 'Seated dinner'],
      agenda: '8:30 arrivals and breakfast, 9:00 CEO kickoff, morning strategy sessions, lunch, two afternoon breakouts, 7:00 dinner',
      branding: 'Yes', fnb: 'Plated dinner', dietary: ['Vegetarian', 'Gluten-free', 'Nut allergy'],
      dietary_detail: '4 vegetarian, 2 gluten-free, 1 nut allergy', bar: 'Deluxe hosted bar',
      av: ['Projector & screen', 'Wireless microphones', 'Livestream / hybrid'], arrival: 'A mix', rooms: 'Possibly',
      approvers: 'our COO (budget) and CEO (agenda)', budget: '$15k–$35k',
      anything: 'Two partners will join remotely for the morning session.',
    } },
  };
  Object.assign(e1, mockGuide(e1));
  e1.guide.approved_at = ago(1); e1.guide.approved_by = 'Coordinator';
  events.push(e1);
  booked(e1.id, 0);
  requests.push({ id: 'aaaaaaa1-0000-4000-8000-000000000001', event_id: e1.id, created_at: ago(0, 5), kind: 'question', source: 'client_portal',
    body: 'Can our two remote partners present over video during the morning session, and will someone help them test beforehand?', analysis: null, status: 'open' });
  log(e1.id, 'client', 'Asked a question in the guide', null, ago(0, 5));

  // 2. Product launch reception: proposal out, not booked yet. The client knows the concierge exists but can't get in.
  const e2Contact = { name: 'Jordan Ellis', email: 'jordan.ellis@example.com', company: 'Meridian Labs', is_member: false };
  const e2Inquiry = 'We are launching a new product and would like to host a cocktail reception for about 120 guests on February 26, with a short presentation. Could you suggest a space?';
  events.push({
    id: '22222222-2222-4222-8222-222222222222', created_at: ago(6), updated_at: ago(1), status: 'proposal_sent',
    client_token: 'demo-meridian-4p9x', title: 'Meridian Labs · Product launch reception', event_type: 'corporate',
    contact: e2Contact, inquiry_text: e2Inquiry, triage: mockTriage(e2Inquiry, e2Contact),
    intake: null, guide: null, brief: null, beo: null,
  });
  events[events.length - 1].reply_draft = events[events.length - 1].triage.reply_draft;
  log('22222222-2222-4222-8222-222222222222', 'ai', 'Inquiry triaged; reply drafted', null, ago(6));
  log('22222222-2222-4222-8222-222222222222', 'coordinator', 'Reply sent to client', null, ago(6));
  log('22222222-2222-4222-8222-222222222222', 'coordinator', 'Proposal sent; client told about the planning concierge', null, ago(1));

  // 3. Fresh inquiry waiting for a reply.
  const e3Contact = { name: 'James Corrigan', email: 'jcorrigan@example.com', company: 'Corrigan & Webb LLP', is_member: false };
  const e3Inquiry = 'Our firm would like to host a client appreciation cocktail reception for roughly 90 guests on January 22. Looking for something elegant, with a few short remarks from our managing partner.';
  const t3 = mockTriage(e3Inquiry, e3Contact);
  events.push({
    id: '33333333-3333-4333-8333-333333333333', created_at: ago(0, 3), updated_at: ago(0, 3), status: 'inquiry',
    client_token: 'demo-corrigan-8d1q', title: 'Corrigan & Webb · Client reception', event_type: 'corporate',
    contact: e3Contact, inquiry_text: e3Inquiry, triage: t3, reply_draft: t3.reply_draft,
    intake: null, guide: null, brief: null, beo: null,
  });
  log('33333333-3333-4333-8333-333333333333', 'ai', 'Inquiry triaged; reply drafted', null, ago(0, 3));

  // 4. Client dinner for the change-log demo: booked, guide shared, 80 guests in the Ballroom, plated dinner.
  const e4Contact = { name: 'Nora Bennett', email: 'nora.bennett@example.com', company: 'Keystone Partners', is_member: false };
  const e4Inquiry = 'We would like to host our annual client dinner for about 80 guests on April 15: a drinks reception, a plated three-course dinner and a few short remarks from our managing partner.';
  const e4 = {
    id: '44444444-4444-4444-8444-444444444444', created_at: ago(12), updated_at: ago(2), status: 'guide_shared',
    client_token: 'demo-keystone-80', title: 'Keystone Partners · Annual client dinner', event_type: 'corporate',
    contact: e4Contact, inquiry_text: e4Inquiry, reply_draft: null,
    triage: { ...mockTriage(e4Inquiry, e4Contact), spaces: [{ space_id: 'ballroom', name: 'The Ballroom', capacity: 250, reason: 'Best fit: rounds for 80 with room for remarks.' }] },
    intake: { submitted_at: ago(4), answers: {
      occasion: 'Annual client appreciation dinner for Keystone Partners.',
      date: 'Thursday, April 15', guests: 80, timing: 'Evening',
      format: ['Cocktail reception', 'Seated dinner', 'Presentations or keynote'],
      agenda: '6:00 drinks reception, 7:00 seated dinner, 8:15 remarks from the managing partner',
      branding: 'No', fnb: 'Plated dinner', dietary: ['Vegetarian'], dietary_detail: '6 vegetarian', bar: 'Deluxe hosted bar',
      av: ['Wireless microphones', 'Podium'], arrival: 'A mix', rooms: 'No',
      approvers: 'Managing partner', budget: '', anything: '',
    } },
  };
  Object.assign(e4, mockGuide(e4));
  e4.guide.approved_at = ago(2); e4.guide.approved_by = 'Coordinator';
  e4.beo.menu = { ...e4.beo.menu, courses: { Appetizer: 'Fitler Chopped Salad', 'Entrée': 'Roasted Chicken Breast', 'Second entrée': 'Braised Beef Short Rib', Dessert: 'Classic Cheesecake' } };
  e4.beo.revision = 1;
  events.push(e4);
  booked(e4.id, 1);

  return { events, requests, activity };
}
