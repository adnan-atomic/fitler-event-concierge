// Cloudflare Worker: JSON API for the Event Concierge prototype. Static assets (the React app)
// are served by Workers Assets; only /api/* reaches this code.
import { getStore } from './store.js';
import { triage, generateGuide, checkChange, answerFaq, resolveModel } from './ai.js';
import { mockTriage, draftPlan } from './mock.js';
import { checkText, checkGuide } from '../shared/guardrails.js';
import { mailConfig, parseRecipients, readPdf, sendGuideEmail } from './mail.js';
import { KB } from '../shared/kb.js';
import { MODULES, moduleById, moduleOfField, valuesFromEvent, answersFromModules, diffModule, missingFields, setupWithLayout } from '../shared/modules.js';

// Who confirms changes in the demo (no logins yet). Set COORDINATOR_PERSON in Cloudflare to change it.
const coordinatorPerson = (env) => env.COORDINATOR_PERSON || 'Sam Rivera, Events coordinator';

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
const uuid = () => crypto.randomUUID();
const token = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20);
const typeLabel = { corporate: 'Corporate event', other: 'Event' };
// Clients get access to the concierge only once their event is booked.
const BOOKED = ['concierge_sent', 'intake_complete', 'in_review', 'guide_shared'];
const FREEMAIL = /^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton|protonmail|msn|gmx|mail|yandex)\./i;
// The guide PDF can only go to the booking contact, or colleagues at the same company domain.
function allowedRecipient(e, addr) {
  const own = String(e.contact?.email || '').toLowerCase();
  if (!own) return false;
  if (addr === own) return true;
  const domain = own.split('@')[1] || '';
  return !!domain && !FREEMAIL.test(domain) && addr.endsWith(`@${domain}`);
}

async function faqProbe(env) {
  const r = await answerFaq(env, 'What AV is available?', { title: 'Health check', event_type: 'corporate' });
  if (r.engine !== 'claude') throw new Error(r.error || 'Model call fell back to template');
  return true;
}

// The four guided modules as the client sees them. Confirmed values only ever come from the coordinator;
// anything sent but not yet confirmed is returned separately as pending.
function modulesView(e, requests = []) {
  const st = e.intake?.modules || null;
  const planned = e.intake?.answers ? valuesFromEvent(e) : null; // events planned before modules, and the BEO once it exists
  const open = requests.filter((r) => r.status === 'open' && r.analysis?.structured);
  return MODULES.map((m) => {
    const s = st?.[m.id] || {};
    let confirmed = s.confirmed || (!st && planned ? planned[m.id] : null);
    if (confirmed && planned && e.beo) {
      // The BEO is the source of truth for guests, courses and AV once the coordinator has confirmed them.
      if (m.id === 'space') confirmed = { ...confirmed, guests: planned.space.guests };
      if (m.id === 'menus') confirmed = { ...confirmed, courses: planned.menus.courses };
      if (m.id === 'enhancements') confirmed = { ...confirmed, av: planned.enhancements.av };
    }
    const rows = open.flatMap((r) => (r.analysis.module ? (r.analysis.module === m.id ? r.analysis.mismatches || [] : []) : (r.analysis.mismatches || []).filter((x) => moduleOfField(x.field) === m.id)));
    return {
      id: m.id, title: m.title,
      status: rows.length ? 'pending' : confirmed ? 'confirmed' : 'not_started',
      confirmed: confirmed || null,
      pending: s.pending || null,
      pending_rows: rows.map((x) => ({ field: x.field, before: x.current, after: x.requested })),
      confirmed_at: s.confirmed_at || null, confirmed_by: s.confirmed_by || null,
    };
  });
}

// Apply a confirmed module to the coordinator's BEO draft (guests, layout, courses, AV).
function applyModuleToBeo(beo, moduleId, v = {}) {
  const next = structuredClone(beo || {});
  const changed = [];
  if (moduleId === 'space') {
    if (Number(v.guests) && Number(v.guests) !== Number(next.guest_count)) { next.guest_count = Number(v.guests); changed.push('Guest count'); }
    if (v.layout && !String(next.setup || '').startsWith(v.layout)) { next.setup = setupWithLayout(next.setup, v.layout); changed.push('Room setup'); }
  }
  if (moduleId === 'menus' && v.courses && Object.keys(v.courses).length) { next.menu = { ...(next.menu || {}), courses: { ...(next.menu?.courses || {}), ...v.courses } }; changed.push('Menu'); }
  if (moduleId === 'enhancements' && Array.isArray(v.av)) { next.av = v.av; changed.push('AV'); }
  next.changed = changed;
  next.revision = (next.revision || 1) + 1;
  next.revised_at = new Date().toISOString();
  return next;
}

// Keep only known module fields and values from Fitler Club's own option lists.
function cleanModule(moduleId, raw = {}) {
  const m = moduleById(moduleId);
  const out = {};
  for (const f of m.fields) {
    const v = raw[f.key];
    if (f.type === 'number') out[f.key] = Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(2000, Math.round(Number(v))) : '';
    else if (f.type === 'multi') out[f.key] = [].concat(v || []).map(String).filter((x) => f.options.includes(x));
    else if (f.type === 'extras') out[f.key] = [].concat(v || []).map(String).filter((x) => KB.addons.some((a) => a.name === x));
    else if (f.type === 'chips') out[f.key] = f.options.includes(v) ? v : '';
    else if (f.type === 'room') out[f.key] = KB.spaces.some((s) => s.id === v) ? v : '';
    else if (f.type === 'courses') out[f.key] = Object.fromEntries(Object.entries(v || {}).filter(([c, x]) => (KB.courses[c] || []).includes(x)));
    else out[f.key] = String(v ?? '').trim().slice(0, f.type === 'longtext' ? 1500 : 200);
  }
  if (out.fnb !== 'Plated dinner') delete out.courses;
  return out;
}

function clientView(e, requests) {
  return {
    title: e.title, event_type: e.event_type, status: e.status,
    contact: { name: e.contact?.name },
    intake_submitted: !!e.intake?.submitted_at,
    guide: e.status === 'guide_shared' ? e.guide : null,
    // Confirmed event details (from the coordinator's BEO draft). Pending changes never appear here until confirmed.
    details: e.status === 'guide_shared' && e.beo ? {
      date: e.beo.date, guests: e.beo.guest_count, space: e.beo.space,
      menu_style: e.beo.menu?.items?.length ? e.beo.menu.items.map((i) => `${i.meal}: ${i.selection}`).join(' · ') : (e.beo.menu?.style || ''),
      courses: e.beo.menu?.courses || null, av: e.beo.av || [],
    } : null,
    change_options: { courses: KB.courses, av: KB.av.map((a) => a.name) },
    modules: BOOKED.includes(e.status) ? modulesView(e, requests) : null,
    suggested_space: e.guide?.space?.id || e.triage?.spaces?.[0]?.space_id || null,
    requests: requests.filter((r) => r.source === 'client_portal').map((r) => ({
      id: r.id, kind: r.kind, body: r.body, created_at: r.created_at, status: r.status, answer: r.analysis?.answer || null, applied: !!r.analysis?.applied_at,
      structured: !!r.analysis?.structured,
      changes: r.analysis?.structured ? (r.analysis.mismatches || []).map((m) => ({ field: m.field, before: m.current, after: m.requested })) : null,
      confirmed_at: r.analysis?.applied_at || null, confirmed_by: r.analysis?.applied_by || null,
    })),
  };
}

// Keep the client's planning guide in step when the coordinator applies a new guest count.
function syncGuideGuests(guide, from, to) {
  if (!guide || !to || from === to) return guide;
  const g = structuredClone(guide);
  delete g.estimate;
  if (from) {
    const fix = (t) => typeof t !== 'string' ? t : t
      .replace(new RegExp(`(Guests:\\s*(?:about|around|roughly)?\\s*)${from}\\b`, 'gi'), `$1${to}`)
      .replace(new RegExp(`\\b(about|around|roughly|for)\\s+${from}\\b`, 'gi'), `$1 ${to}`)
      .replace(new RegExp(`\\b${from}(\\s+(?:seated\\s+)?(?:guests|people|friends|attendees|covers))`, 'gi'), `${to}$1`);
    g.intro = fix(g.intro);
    g.sections = (g.sections || []).map((s) => ({ ...s, body: fix(s.body), items: (s.items || []).map(fix) }));
    g.decisions = (g.decisions || []).map((d) => ({ ...d, text: fix(d.text) }));
    g.next_steps = (g.next_steps || []).map((n) => ({ ...n, text: fix(n.text) }));
  }
  g.updated_at = new Date().toISOString();
  g.update_note = `Updated to ${to} guests`;
  return g;
}

// Apply flagged BEO differences to the BEO draft (coordinator-initiated).
function applyToBeo(beo, mismatches = []) {
  const next = structuredClone(beo || {});
  const applied = [];
  for (const m of mismatches) {
    if (!m.requested || /not stated|unclear|unknown|tbd|tbc|to confirm|n\/a/i.test(String(m.requested))) continue; // nothing concrete to apply
    applied.push(m.field);
    if (m.field === 'Guest count' && /^\d+$/.test(m.requested)) next.guest_count = Number(m.requested);
    else if (m.field.startsWith('Menu')) {
      const course = m.field.split(': ')[1];
      next.menu = { ...(next.menu || {}) };
      if (course) next.menu.courses = { ...(next.menu.courses || {}), [course]: m.requested };
      else next.menu.notes = m.requested;
    }
    else if (m.field.startsWith('Dietary: ')) {
      const need = m.field.slice(9);
      next.dietary = next.dietary || [];
      const cur = next.dietary.find((d) => d.need === need);
      if (cur) cur.count = Number(m.requested) || m.requested; else next.dietary.push({ need, count: Number(m.requested) || m.requested });
    } else if (/start time/i.test(m.field)) {
      const word = m.field.split(' ')[0].toLowerCase();
      const entry = (next.timeline || []).find((x) => x.item.toLowerCase().includes(word));
      if (entry) entry.time = m.requested.replace(/\s?(AM|PM)$/i, ''); else next.start_time = m.requested;
    } else if (m.field === 'AV') {
      const item = m.requested.replace(/^add\s+(a|an|the)?\s*/i, '');
      next.av = [...new Set([...(next.av || []), item.charAt(0).toUpperCase() + item.slice(1)])];
    } else if (m.field === 'Room setup') {
      if (/rounds|long table|theatre|theater|classroom|cocktail|reception|boardroom|u-shape|banquet|lounge|standing/i.test(m.requested)) next.setup = m.requested;
      else applied.pop(); // not a concrete layout: leave for the coordinator
    } else if (m.field !== 'Guest count') applied.pop(); // nothing on the BEO draft to change for this field
  }
  next.changed = applied;
  next.revision = (next.revision || 1) + 1;
  next.revised_at = new Date().toISOString();
  return next;
}

async function handle(req, env, url) {
  const store = getStore(env);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method;
  const body = method === 'GET' ? {} : await req.json().catch(() => ({}));
  const parts = path.split('/').filter(Boolean); // ['api', ...]

  if (path === '/api/config') {
    return json({ store: store.kind, ai: env.ANTHROPIC_API_KEY ? 'claude' : 'template', model: env.ANTHROPIC_API_KEY ? (env.ANTHROPIC_MODEL || 'auto') : null, email: mailConfig(env).enabled });
  }
  if (path === '/api/health') {
    // Diagnostics: storage, AI engine and email setup, without exposing secrets.
    const mc = mailConfig(env);
    const out = { store: store.kind, ai: env.ANTHROPIC_API_KEY ? 'claude' : 'template', email: mc.enabled ? { provider: 'mailgun', domain: mc.domain, region: mc.base.includes('.eu.') ? 'eu' : 'us', from: mc.from, bcc: !!mc.bcc, reply_to: !!mc.replyTo } : 'off' };
    try { out.events = (await store.listEvents()).length; out.store_ok = true; } catch (e) { out.store_ok = false; out.store_error = e.message.slice(0, 200); }
    if (env.ANTHROPIC_API_KEY) {
      try { out.model = await resolveModel(env); out.ai_ok = !!(await faqProbe(env)); } catch (e) { out.ai_ok = false; out.ai_error = e.message.slice(0, 200); }
    }
    return json(out);
  }

  // ---------------- Client portal (token-scoped) ----------------
  if (parts[1] === 'c' && parts[2]) {
    const e = await store.getEventByToken(parts[2]);
    if (!e) return json({ error: 'Not found' }, 404);
    const action = parts[3];
    // Before booking the client link shows only that the planning space opens once the event is booked.
    if (!BOOKED.includes(e.status)) {
      if (!action && method === 'GET') return json({ locked: true, status: 'not_booked' });
      return json({ error: 'Your planning space opens once your event is booked.' }, 403);
    }
    const own = String(e.contact?.email || '').toLowerCase();
    const ownDomain = own.split('@')[1] || '';
    if (!action && method === 'GET') return json({ ...clientView(e, await store.listRequests(e.id)), email_enabled: mailConfig(env).enabled, contact_email: own, colleague_domain: ownDomain && !FREEMAIL.test(ownDomain) ? ownDomain : null });

    if (action === 'module' && method === 'POST') {
      // The client sends one module to the coordinator. Every selection and change goes to the change log as pending.
      const mod = moduleById(body.module);
      if (!mod) return json({ error: 'Unknown module' }, 400);
      const values = cleanModule(mod.id, body.values);
      const missing = missingFields(mod.id, values);
      if (missing.length) return json({ error: `Please add: ${missing.join(', ')}` }, 400);
      const reqs = await store.listRequests(e.id);
      const view = modulesView(e, reqs).find((m) => m.id === mod.id);
      const rows = diffModule(mod.id, view.confirmed || {}, values);
      if (!rows.length) return json({ error: 'Nothing has changed yet. Adjust a selection, then send.' }, 400);
      const now = new Date().toISOString();
      for (const r of reqs.filter((x) => x.status === 'open' && x.analysis?.module === mod.id)) {
        await store.updateRequest(r.id, { status: 'resolved', analysis: { ...(r.analysis || {}), superseded_at: now } });
      }
      const first = !view.confirmed;
      const who = e.contact?.name || 'Client';
      const id = uuid();
      await store.insertRequest({ id, event_id: e.id, created_at: now, kind: 'change', source: 'client_portal', status: 'open',
        body: `${mod.title}: ${rows.map((x) => `${x.field}: ${first ? x.requested : `${x.current} → ${x.requested}`}`).join('; ')}`,
        analysis: { structured: true, module: mod.id, module_title: mod.title, first_selection: first, requested_by: who,
          summary: `${mod.title}: ${rows.length} ${first ? 'selection' : 'change'}${rows.length > 1 ? 's' : ''}`,
          mismatches: rows.map((x) => ({ ...x, departments: [], severity: 'medium', note: first ? 'New selection' : '' })), values } });
      const modules = { ...(e.intake?.modules || {}), [mod.id]: { ...(e.intake?.modules?.[mod.id] || {}), pending: values, submitted_at: now, request_id: id } };
      let intake = { ...(e.intake || {}), modules };
      await store.updateEvent(e.id, { intake });
      await store.log({ event_id: e.id, actor: 'client', action: `${who} sent ${mod.title} (${rows.length} ${first ? 'selection' : 'change'}${rows.length > 1 ? 's' : ''}) for the coordinator to confirm` });
      let drafted = false;
      if (e.status === 'concierge_sent' && MODULES.every((m) => modules[m.id]?.pending || modules[m.id]?.confirmed)) {
        // All four modules sent: draft the planning guide, brief and BEO for the coordinator to review.
        const vals = Object.fromEntries(MODULES.map((m) => [m.id, modules[m.id].pending || modules[m.id].confirmed]));
        intake = { ...intake, answers: answersFromModules(vals), submitted_at: now };
        await store.updateEvent(e.id, { intake, status: 'intake_complete' });
        const gen = await generateGuide(env, { ...e, intake });
        await store.updateEvent(e.id, { ...gen.result, status: 'in_review' });
        await store.log({ event_id: e.id, actor: 'ai', action: 'All four modules sent: planning guide, brief and BEO drafted for coordinator review', detail: { engine: gen.engine, ms: gen.ms } });
        drafted = true;
      }
      return json({ ok: true, changes: rows.length, drafted });
    }
    if (action === 'intake' && method === 'POST') {
      if (e.status !== 'concierge_sent') return json({ error: 'Intake already submitted' }, 409);
      const intake = { answers: body.answers || {}, submitted_at: new Date().toISOString() };
      await store.updateEvent(e.id, { intake, status: 'intake_complete' });
      await store.log({ event_id: e.id, actor: 'client', action: 'Concierge intake completed' });
      const gen = await generateGuide(env, { ...e, intake });
      await store.updateEvent(e.id, { ...gen.result, status: 'in_review' });
      await store.log({ event_id: e.id, actor: 'ai', action: 'Planning guide, brief and BEO drafted for coordinator review', detail: { engine: gen.engine, ms: gen.ms } });
      return json({ ok: true });
    }
    if (action === 'faq' && method === 'POST') {
      const q = String(body.question || '').slice(0, 500);
      const out = await answerFaq(env, q, e);
      let { answer, answered, source } = out.result;
      if (checkText(answer).length) { answer = "That's one for your coordinator, who will follow up with you personally."; answered = false; }
      if (!answered) {
        await store.insertRequest({ id: uuid(), event_id: e.id, created_at: new Date().toISOString(), kind: 'question', source: 'client_portal', body: q, analysis: { ai_attempt: out.result.answer }, status: 'open' });
      }
      await store.log({ event_id: e.id, actor: 'ai', action: answered ? 'Answered a client FAQ' : 'Routed a client question to the coordinator', detail: { question: q, engine: out.engine } });
      return json({ answer, answered, source, engine: out.engine });
    }
    if (action === 'request' && method === 'POST') {
      const kind = body.kind === 'change' ? 'change' : 'question';
      const text = String(body.body || '').slice(0, 2000);
      let analysis = null;
      if (kind === 'change' && e.beo) analysis = (await checkChange(env, e.beo, text)).result;
      if (body.selections?.length) analysis = { ...(analysis || {}), selections: body.selections };
      await store.insertRequest({ id: uuid(), event_id: e.id, created_at: new Date().toISOString(), kind, source: 'client_portal', body: text, analysis, status: 'open' });
      await store.log({ event_id: e.id, actor: 'client', action: kind === 'change' ? 'Requested a change from the guide' : 'Asked a question in the guide' });
      return json({ ok: true });
    }
    if (action === 'change' && method === 'POST') {
      // Structured change request from the client's "Change your event" page: guest count, menu course, AV packages.
      if (e.status !== 'guide_shared' || !e.beo) return json({ error: 'Changes open once your coordinator has shared your guide' }, 409);
      const b = e.beo;
      const mismatches = [];
      const g = Number(body.guests);
      if (body.guests !== undefined && body.guests !== '' && Number.isInteger(g) && g > 0 && g <= 2000 && g !== Number(b.guest_count)) {
        const diff = g - Number(b.guest_count || 0);
        mismatches.push({ field: 'Guest count', current: String(b.guest_count ?? ''), requested: String(g), departments: ['Kitchen', 'Staffing', 'Setup'], severity: Math.abs(diff) >= 10 ? 'high' : 'medium', note: `${diff > 0 ? '+' : ''}${diff} guests` });
      }
      for (const [course, choice] of Object.entries(body.courses || {})) {
        const options = KB.courses[course];
        const cur = b.menu?.courses?.[course] || '';
        if (options && options.includes(choice) && choice !== cur) mismatches.push({ field: `Menu: ${course}`, current: cur || 'Not set', requested: choice, departments: ['Kitchen'], severity: 'medium', note: '' });
      }
      const avNames = KB.av.map((a) => a.name);
      for (const item of [...new Set(body.av_add || [])]) {
        if (avNames.includes(item) && !(b.av || []).includes(item)) mismatches.push({ field: 'AV', current: (b.av || []).join(', ') || 'None', requested: `Add ${item}`, departments: ['AV', 'Setup'], severity: 'medium', note: '' });
      }
      if (!mismatches.length) return json({ error: 'Nothing has changed yet. Adjust a detail above, then send.' }, 400);
      const note = String(body.note || '').trim().slice(0, 500);
      const summary = mismatches.map((m) => (m.field === 'AV' ? m.requested.replace(/^Add /, 'Add AV: ') : `${m.field}: ${m.current} → ${m.requested}`)).join('; ');
      const now = new Date().toISOString();
      await store.insertRequest({ id: uuid(), event_id: e.id, created_at: now, kind: 'change', source: 'client_portal', status: 'open',
        body: summary + (note ? `\nNote: ${note}` : ''),
        analysis: { structured: true, requested_by: e.contact?.name || 'Client', summary: `${mismatches.length} change${mismatches.length > 1 ? 's' : ''} requested`, mismatches, note } });
      await store.log({ event_id: e.id, actor: 'client', action: `${e.contact?.name || 'Client'} requested ${mismatches.length} change${mismatches.length > 1 ? 's' : ''}: ${summary}` });
      return json({ ok: true, changes: mismatches.length });
    }
    if (action === 'email' && method === 'POST') {
      // Client emails their approved guide (PDF made in the browser) to themselves or colleagues.
      if (!mailConfig(env).enabled) return json({ error: 'Email is not set up yet. Your coordinator can send the guide instead.' }, 503);
      if (e.status !== 'guide_shared' || !e.guide) return json({ error: 'The guide is not ready to send yet' }, 409);
      const { valid, invalid } = parseRecipients(body.to);
      if (invalid.length) return json({ error: `Please check this address: ${invalid[0]}` }, 400);
      if (!valid.length) return json({ error: 'Add at least one email address' }, 400);
      const blocked = valid.filter((x) => !allowedRecipient(e, x));
      if (blocked.length) {
        const dom = own.split('@')[1];
        return json({ error: `For your privacy, the guide can only be sent to ${own}${dom && !FREEMAIL.test(dom) ? ` or colleagues at @${dom}` : ''}.` }, 403);
      }
      if (valid.length > 3) return json({ error: 'You can send to up to 3 people at a time' }, 400);
      const hourAgo = Date.now() - 3600e3;
      const recent = (await store.listActivity(e.id, 100)).filter((a) => a.action?.startsWith('Emailed the planning guide') && new Date(a.created_at).getTime() > hourAgo);
      if (recent.length >= 5) return json({ error: 'This guide has been emailed several times in the last hour. Please try again later.' }, 429);
      let pdf;
      try { pdf = readPdf(body.pdf_base64); } catch (err) { return json({ error: err.message }, err.status || 400); }
      const slug = String(e.title || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'event';
      try {
        const sent = await sendGuideEmail(env, {
          to: valid, senderName: e.contact?.name, eventTitle: e.title,
          note: String(body.note || '').trim().slice(0, 600), pdf, filename: `fitler-club-${slug}-guide.pdf`,
        });
        await store.log({ event_id: e.id, actor: 'client', action: `Emailed the planning guide to ${valid.length === 1 ? valid[0] : `${valid.length} people`}`, detail: { to: valid, mailgun_id: sent.id, bytes: pdf.length } });
        return json({ ok: true, to: valid });
      } catch (err) {
        await store.log({ event_id: e.id, actor: 'system', action: 'Guide email failed', detail: { error: err.message, detail: err.detail } });
        return json({ error: err.status === 503 ? err.message : `The email could not be sent (${err.message}).` }, err.status || 502);
      }
    }
    return json({ error: 'Unknown client action' }, 404);
  }

  // ---------------- Coordinator API ----------------

  if (path === '/api/reset' && method === 'POST') { await store.reset(); return json({ ok: true }); }

  if (path === '/api/events' && method === 'GET') {
    const [events, requests, activity] = await Promise.all([store.listEvents(), store.listRequests(), store.listActivity(null, 15)]);
    const open = {};
    for (const r of requests) if (r.status === 'open') open[r.event_id] = (open[r.event_id] || 0) + 1;
    return json({
      events: events.map((e) => ({ id: e.id, title: e.title, status: e.status, event_type: e.event_type, contact: e.contact, created_at: e.created_at, updated_at: e.updated_at,
        fit: e.triage?.fit, guests: e.beo?.guest_count || e.triage?.extracted?.guests, date: e.intake?.answers?.date || e.triage?.extracted?.date, open_requests: open[e.id] || 0, space: e.triage?.spaces?.[0]?.space_id || e.triage?.spaces?.[0]?.id || null })),
      activity: activity.map((a) => ({ ...a, event_title: events.find((e) => e.id === a.event_id)?.title })),
    });
  }

  if (path === '/api/events' && method === 'POST') {
    const inquiry = String(body.inquiry_text || '').trim();
    if (!inquiry) return json({ error: 'inquiry_text required' }, 400);
    const contact = body.contact || {};
    // Avoid duplicate pipeline entries: the same inquiry from the same person opens the existing event.
    const norm = (x) => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const dupe = (await store.listEvents()).find((x) => norm(x.inquiry_text) === norm(inquiry) && norm(x.contact?.email) === norm(contact.email));
    if (dupe) return json({ id: dupe.id, duplicate: true });
    const t = await triage(env, inquiry, contact);
    let reply = t.result.reply_draft;
    if (checkText(reply).length) reply = mockTriage(inquiry, contact).reply_draft; // never let a risky draft through
    const type = t.result.extracted?.event_type === 'corporate' ? 'corporate' : 'other';
    const e = {
      id: uuid(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), status: 'inquiry', client_token: token(),
      title: `${contact.company || contact.name || 'New client'} · ${typeLabel[type] || 'Event'}`, event_type: type,
      contact, inquiry_text: inquiry, triage: t.result, reply_draft: reply, intake: null, guide: null, brief: null, beo: null,
    };
    await store.insertEvent(e);
    await store.log({ event_id: e.id, actor: 'ai', action: 'Inquiry triaged; reply drafted', detail: { engine: t.engine, ms: t.ms } });
    return json({ id: e.id, engine: t.engine, ms: t.ms });
  }

  if (parts[1] === 'events' && parts[2]) {
    const e = await store.getEvent(parts[2]);
    if (!e) return json({ error: 'Not found' }, 404);
    const action = parts[3];
    if (!action && method === 'GET') {
      const [requests, activity] = await Promise.all([store.listRequests(e.id), store.listActivity(e.id, 50)]);
      return json({ event: e, requests, activity });
    }
    if (!action && method === 'PATCH') {
      const allowed = {};
      for (const k of ['reply_draft', 'guide', 'title', 'event_type']) if (k in body) allowed[k] = body[k];
      return json({ event: await store.updateEvent(e.id, allowed) });
    }
    if (action === 'triage' && method === 'POST') {
      const t = await triage(env, e.inquiry_text, e.contact);
      const reply = checkText(t.result.reply_draft).length ? mockTriage(e.inquiry_text, e.contact).reply_draft : t.result.reply_draft;
      await store.updateEvent(e.id, { triage: t.result, reply_draft: reply });
      await store.log({ event_id: e.id, actor: 'ai', action: 'Inquiry re-triaged', detail: { engine: t.engine, ms: t.ms } });
      return json({ ok: true, engine: t.engine });
    }
    if (action === 'send-reply' && method === 'POST') {
      const flags = checkText(body.reply || e.reply_draft || '');
      if (flags.length && !body.override_note) return json({ error: 'Guardrail flags', flags }, 409);
      await store.updateEvent(e.id, { reply_draft: body.reply ?? e.reply_draft, status: 'replied' });
      await store.log({ event_id: e.id, actor: 'coordinator', action: 'Reply sent to client', detail: { override_note: body.override_note || null } });
      return json({ ok: true });
    }
    if (action === 'send-proposal' && method === 'POST') {
      if (e.status !== 'replied') return json({ error: 'Send the first reply before the proposal' }, 409);
      await store.updateEvent(e.id, { status: 'proposal_sent' });
      await store.log({ event_id: e.id, actor: 'coordinator', action: 'Proposal sent; client told about the planning concierge' });
      return json({ ok: true });
    }
    if ((action === 'mark-booked' || action === 'send-concierge') && method === 'POST') {
      if (e.status !== 'proposal_sent') return json({ error: 'Mark the proposal as sent first. Clients get access only once they book.' }, 409);
      if (e.event_type !== 'corporate') return json({ error: 'The concierge covers corporate events for now.' }, 409);
      await store.updateEvent(e.id, { status: 'concierge_sent' });
      await store.log({ event_id: e.id, actor: 'coordinator', action: 'Booking confirmed; client access to the planning concierge opened' });
      return json({ ok: true, link: `/c/${e.client_token}` });
    }
    if (action === 'draft-plan' && method === 'GET') {
      // Coordinator-only draft plan for a PDF at any stage; nothing is stored or sent to the client.
      const out = draftPlan(e);
      return json({ title: e.title, contact_name: e.contact?.name || '', status: e.status, basis: out.basis, guide: out.guide });
    }
    if (action === 'generate' && method === 'POST') {
      if (!e.intake) return json({ error: 'No intake yet' }, 409);
      const gen = await generateGuide(env, e);
      await store.updateEvent(e.id, { ...gen.result, status: 'in_review' });
      await store.log({ event_id: e.id, actor: 'ai', action: 'Planning guide regenerated', detail: { engine: gen.engine, ms: gen.ms } });
      return json({ ok: true, engine: gen.engine });
    }
    if (action === 'approve' && method === 'POST') {
      const pendingModules = (await store.listRequests(e.id)).filter((r) => r.status === 'open' && r.analysis?.module);
      if (pendingModules.length) return json({ error: `Confirm the client's module selections in the change log first (${pendingModules.map((r) => r.analysis.module_title).join(', ')}). Nothing is shown to the client as confirmed until you do.` }, 409);
      const guide = body.guide || e.guide;
      const flags = checkGuide(guide);
      if (flags.length && !body.override_note) return json({ error: 'Guardrail flags', flags }, 409);
      const approved = { ...guide, approved_at: new Date().toISOString(), approved_by: 'Coordinator' };
      await store.updateEvent(e.id, { guide: approved, status: 'guide_shared' });
      await store.log({ event_id: e.id, actor: 'coordinator', action: `Guide reviewed and shared with client${flags.length ? ` (${flags.length} flag(s) overridden)` : ' (0 guardrail flags)'}`, detail: { override_note: body.override_note || null } });
      return json({ ok: true, link: `/c/${e.client_token}` });
    }
    if (action === 'check-change' && method === 'POST') {
      if (!e.beo) return json({ error: 'No BEO yet' }, 409);
      const msg = String(body.message || '').slice(0, 4000);
      const out = await checkChange(env, e.beo, msg);
      const r = { id: uuid(), event_id: e.id, created_at: new Date().toISOString(), kind: 'email', source: 'coordinator', body: msg, analysis: out.result, status: 'open' };
      await store.insertRequest(r);
      await store.log({ event_id: e.id, actor: 'ai', action: `Client email checked against BEO: ${out.result.mismatches?.length || 0} difference(s) flagged`, detail: { engine: out.engine, ms: out.ms } });
      return json({ request: r, engine: out.engine });
    }
  }

  if (parts[1] === 'requests' && parts[2] && method === 'POST') {
    const action = parts[3];
    const all = await store.listRequests();
    const r = all.find((x) => x.id === parts[2]);
    if (!r) return json({ error: 'Not found' }, 404);
    if (action === 'apply') {
      if (r.status !== 'open' || r.analysis?.applied_at) return json({ error: 'These changes are already confirmed' }, 409);
      const e = await store.getEvent(r.event_id);
      if (r.analysis?.module) {
        // Coordinator confirms a module: its selections become confirmed for the client, and the BEO draft follows.
        const by = coordinatorPerson(env); const now = new Date().toISOString();
        const mid = r.analysis.module; const v = r.analysis.values || {};
        const cur = e.intake?.modules?.[mid] || {};
        const modules = { ...(e.intake?.modules || {}), [mid]: { ...cur, confirmed: v, pending: cur.request_id === r.id ? null : cur.pending, confirmed_at: now, confirmed_by: by } };
        const upd = { intake: { ...(e.intake || {}), modules, ...(e.intake?.answers ? { answers: { ...e.intake.answers, ...v } } : {}) } };
        if (e.beo) {
          upd.beo = applyModuleToBeo(e.beo, mid, v);
          if (mid === 'space' && Number(v.guests) && e.guide && Number(v.guests) !== Number(e.beo.guest_count)) upd.guide = syncGuideGuests(e.guide, Number(e.beo.guest_count), Number(v.guests));
        }
        await store.updateEvent(e.id, upd);
        await store.updateRequest(r.id, { status: 'resolved', analysis: { ...(r.analysis || {}), applied_at: now, applied_by: by } });
        await store.log({ event_id: e.id, actor: 'coordinator', action: `${by} confirmed ${r.analysis.module_title} (${r.analysis.mismatches?.length || 0} selection(s))${upd.beo ? ` · BEO draft revision ${upd.beo.revision} (team updates Tripleseat)` : ''}` });
        return json({ ok: true, beo: upd.beo || e.beo });
      }
      const beo = applyToBeo(e.beo, r.analysis?.mismatches);
      const gc = (r.analysis?.mismatches || []).find((m) => m.field === 'Guest count' && /^\d+$/.test(String(m.requested)));
      const from = Number((String(gc?.current || e.beo?.guest_count || '').match(/\d+/) || [])[0]) || null;
      const guide = gc && e.guide ? syncGuideGuests(e.guide, from, Number(gc.requested)) : e.guide;
      await store.updateEvent(e.id, guide !== e.guide ? { beo, guide } : { beo });
      if (guide !== e.guide) await store.log({ event_id: e.id, actor: 'coordinator', action: `Client guide updated to ${gc.requested} guests` });
      const by = coordinatorPerson(env);
      await store.updateRequest(r.id, { status: 'resolved', analysis: { ...(r.analysis || {}), applied_at: new Date().toISOString(), applied_by: by } });
      await store.log({ event_id: e.id, actor: 'coordinator', action: `${by} confirmed ${r.analysis?.mismatches?.length || 0} change(s) · BEO draft revision ${beo.revision} (team updates Tripleseat)`, detail: null });
      return json({ ok: true, beo });
    }
    if (action === 'resolve') {
      const answer = body.answer ? String(body.answer).slice(0, 2000) : null;
      if (answer && checkText(answer).length && !body.override_note) return json({ error: 'Guardrail flags', flags: checkText(answer) }, 409);
      await store.updateRequest(r.id, { status: answer ? 'answered' : 'resolved', analysis: { ...(r.analysis || {}), answer } });
      await store.log({ event_id: r.event_id, actor: 'coordinator', action: answer ? 'Answered a client question' : 'Resolved a request' });
      return json({ ok: true });
    }
  }

  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
    try {
      return await handle(req, env, url);
    } catch (err) {
      console.error(err);
      return json({ error: err.message || 'Server error' }, 500);
    }
  },
};
