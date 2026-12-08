import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { intakeQuestions } from '../../shared/intake.js';
import { KB, sortCourses } from '../../shared/kb.js';
import { GuideView } from '../components/ui.jsx';
import { Mark } from '../components/Mark.jsx';

function FaqPanel({ token }) {
  const [q, setQ] = useState('');
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const ask = async (question) => {
    if (!question.trim()) return;
    setBusy(true); setQ('');
    setLog((l) => [...l, { me: true, text: question }]);
    try {
      const r = await api(`/c/${token}/faq`, { method: 'POST', body: { question } });
      setLog((l) => [...l, { me: false, text: r.answer, routed: !r.answered }]);
    } catch { setLog((l) => [...l, { me: false, text: 'Sorry, something went wrong. Your coordinator can help.' }]); }
    setBusy(false);
  };
  return (
    <aside className="faq-panel no-print">
      <div className="eyebrow">Questions?</div>
      <h3 style={{ margin: '4px 0 10px' }}>Ask the concierge</h3>
      <div className="row" style={{ gap: 6 }}>
        {KB.faqs.map((f) => <button key={f.id} className="chip" style={{ fontSize: 12 }} onClick={() => ask(f.q)} disabled={busy}>{f.q.replace(/\?$/, '')}</button>)}
      </div>
      <div style={{ maxHeight: 340, overflowY: 'auto', marginTop: 10 }}>
        {log.map((m, i) => <div key={i} className={`bubble ${m.me ? 'me' : 'bot'}`} style={{ fontSize: 13.5 }}>{m.text}{m.routed && <span className="note">↪ Sent to your coordinator</span>}</div>)}
        {busy && <div className="bubble bot"><span className="spinner dark" /></div>}
      </div>
      <form className="row" style={{ marginTop: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a question…" />
        <button className="btn sm" disabled={busy || !q.trim()}>Ask</button>
      </form>
      <p className="small muted" style={{ marginBottom: 0 }}>Your coordinator confirms dates, pricing and anything specific to your event.</p>
    </aside>
  );
}

function Intake({ token, data, onDone }) {
  const questions = intakeQuestions();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState({});
  const [draft, setDraft] = useState('');
  const [multi, setMulti] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const end = useRef(null);
  const first = (data.contact?.name || '').split(' ')[0];
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [i, submitting]);

  const q = questions[i];
  const commit = (val) => {
    setAnswers((a) => ({ ...a, [q.id]: val }));
    setDraft(''); setMulti([]);
    setI((n) => n + 1);
  };
  const fmt = (v) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''));
  const submit = async () => {
    setSubmitting(true);
    try { await api(`/c/${token}/intake`, { method: 'POST', body: { answers } }); onDone(); }
    catch (e) { alert(e.message); setSubmitting(false); }
  };

  return (
    <div className="chat">
      <div className="progress"><div style={{ width: `${Math.min(100, (i / questions.length) * 100)}%` }} /></div>
      <div className="bubble bot">Hello{first ? ` ${first}` : ''}, and thank you for visiting Fitler Club. I'm your planning concierge. A few questions, about five minutes, and I'll put together a personalized planning guide that your coordinator will review and share with you.</div>
      {questions.slice(0, i).map((qq) => (
        <React.Fragment key={qq.id}>
          <div className="bubble bot">{qq.prompt}</div>
          <div className="bubble me">{fmt(answers[qq.id]) || <i>Skipped</i>}</div>
        </React.Fragment>
      ))}
      {q && (
        <>
          <div className="bubble bot">{q.prompt}{q.note && <span className="note">{q.note}</span>}</div>
          <div className="answer-area">
            {q.type === 'chips' && <div className="row" style={{ gap: 8 }}>{q.options.map((o) => <button key={o} className="chip" onClick={() => commit(o)}>{o}</button>)}</div>}
            {q.type === 'multi' && (
              <>
                <div className="row" style={{ gap: 8 }}>{q.options.map((o) => <button key={o} className={`chip ${multi.includes(o) ? 'on' : ''}`} onClick={() => setMulti((m) => (m.includes(o) ? m.filter((x) => x !== o) : [...m, o]))}>{o}</button>)}</div>
                <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}><button className="btn sm" disabled={!multi.length} onClick={() => commit(multi)}>Continue</button></div>
              </>
            )}
            {['text', 'number', 'longtext'].includes(q.type) && (
              <form onSubmit={(e) => { e.preventDefault(); if (draft.trim() || q.optional) commit(q.type === 'number' ? Number(draft) || draft : draft.trim()); }}>
                {q.type === 'longtext'
                  ? <textarea className="input" rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={q.placeholder} autoFocus />
                  : <input className="input" type={q.type === 'number' ? 'number' : 'text'} inputMode={q.type === 'number' ? 'numeric' : undefined} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={q.placeholder} autoFocus />}
                <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                  {q.optional && <button type="button" className="btn ghost sm" onClick={() => commit('')}>Skip</button>}
                  <button className="btn sm" disabled={!draft.trim()}>Continue</button>
                </div>
              </form>
            )}
            {q.optional && q.type === 'chips' && <div className="row" style={{ marginTop: 8, justifyContent: 'flex-end' }}><button className="btn ghost sm" onClick={() => commit('')}>Skip</button></div>}
          </div>
        </>
      )}
      {!q && (
        <>
          <div className="bubble bot">Thank you, that's everything I need. Shall I send this to your coordinator to prepare your guide?</div>
          <div className="answer-area row" style={{ justifyContent: 'space-between' }}>
            <button className="btn ghost sm" onClick={() => setI(questions.length - 1)} disabled={submitting}>Change my last answer</button>
            <button className="btn brass" onClick={submit} disabled={submitting}>{submitting ? <><span className="spinner" /> Preparing your guide…</> : 'Send to my coordinator'}</button>
          </div>
        </>
      )}
      <div ref={end} />
    </div>
  );
}

async function makePdf(node, data) {
  const { buildGuidePdf } = await import('../pdf.js');
  return buildGuidePdf(node, { title: data.title, contactName: data.contact?.name });
}

function EmailGuide({ token, data, guideRef, onSent }) {
  const [to, setTo] = useState(data.contact_email || '');
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [stage, setStage] = useState('');
  const [msg, setMsg] = useState(null);
  const send = async (ev) => {
    ev.preventDefault();
    setMsg(null);
    try {
      setStage('Preparing PDF…');
      const pdf = await makePdf(guideRef.current, data);
      const { pdfToBase64 } = await import('../pdf.js');
      setStage('Sending…');
      const r = await api(`/c/${token}/email`, { method: 'POST', body: { to, note, pdf_base64: pdfToBase64(pdf) } });
      setMsg({ ok: true, text: `Sent to ${r.to.join(', ')}. It should arrive within a minute.` });
      setTo(data.contact_email || ''); setNote(''); setShowNote(false);
      onSent?.();
    } catch (e2) { setMsg({ ok: false, text: e2.message || 'The email could not be sent' }); }
    setStage('');
  };
  return (
    <form className="gsec email-box no-print" onSubmit={send}>
      <h3>Email this guide</h3>
      <p className="muted small" style={{ margin: '0 0 12px' }}>We'll send the guide as a PDF to {data.contact_email || 'the email on your booking'}{data.colleague_domain ? <> or colleagues at <b>@{data.colleague_domain}</b> (up to 3, separated by commas)</> : null}.</p>
      <div className="email-row">
        <input className="input" type="text" inputMode="email" autoComplete="email" aria-label="Email address"
          value={to} onChange={(e) => { setTo(e.target.value); setMsg(null); }} placeholder={data.colleague_domain ? `name@${data.colleague_domain}` : 'Your email'} disabled={!!stage || !data.colleague_domain} />
        <button className="btn brass" disabled={!!stage || !to.trim()}>{stage ? <><span className="spinner" /> {stage}</> : 'Send PDF'}</button>
      </div>
      {showNote
        ? <textarea className="input" style={{ marginTop: 10 }} rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a short note (optional)" disabled={!!stage} />
        : <button type="button" className="linkish small" onClick={() => setShowNote(true)}>+ Add a note</button>}
      {msg && <div className={msg.ok ? 'okbox' : 'flagbox'} style={{ marginTop: 10 }}>{msg.text}</div>}
    </form>
  );
}

function RequestBox({ token, onSent }) {
  const [kind, setKind] = useState('question');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await api(`/c/${token}/request`, { method: 'POST', body: { kind, body: text } }); setText(''); onSent(kind === 'change' ? 'Change request sent to your coordinator' : 'Question sent to your coordinator'); }
    finally { setBusy(false); }
  };
  return (
    <div className="gsec no-print">
      <h3>Something not covered?</h3>
      <a className="small" href={`/c/${token}/changes`}>Change your guest count, menu or AV →</a>
      <div className="row" style={{ gap: 6, margin: '6px 0 10px' }}>
        <button className={`chip ${kind === 'question' ? 'on' : ''}`} onClick={() => setKind('question')}>Ask a question</button>
        <button className={`chip ${kind === 'change' ? 'on' : ''}`} onClick={() => setKind('change')}>Request a change</button>
      </div>
      <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'change' ? 'e.g. We are now 42 guests, and 6 are vegan' : 'Ask anything. Your coordinator replies here.'} />
      <div className="spread" style={{ marginTop: 10 }}>
        <span className="small muted">{kind === 'change' ? 'Changes go to your coordinator, who updates your event order.' : 'Your coordinator reads every question.'}</span>
        <button className="btn sm" disabled={!text.trim() || busy} onClick={send}>Send</button>
      </div>
    </div>
  );
}


const fmtWhen = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Focused "Change your event" page: confirmed details, a structured change form, and the status of each request.
function ChangesPage({ token, data, reload }) {
  const d = data.details || {};
  const opts = data.change_options || { courses: {}, av: [] };
  const courseNames = sortCourses(Object.keys(d.courses || {}));
  const [guests, setGuests] = useState(d.guests ?? '');
  const [courses, setCourses] = useState({ ...(d.courses || {}) });
  const [avAdd, setAvAdd] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const avAvailable = (opts.av || []).filter((a) => !(d.av || []).includes(a));
  const dirty = Number(guests) !== Number(d.guests) || courseNames.some((c) => courses[c] !== d.courses[c]) || avAdd.length > 0;
  const changeReqs = (data.requests || []).filter((r) => r.structured);
  const submit = async (ev) => {
    ev.preventDefault();
    setBusy(true); setMsg(null);
    const changedCourses = Object.fromEntries(courseNames.filter((c) => courses[c] !== d.courses[c]).map((c) => [c, courses[c]]));
    try {
      const r = await api(`/c/${token}/change`, { method: 'POST', body: { guests: Number(guests), courses: changedCourses, av_add: avAdd, note } });
      setMsg({ ok: true, text: `${r.changes} change${r.changes > 1 ? 's' : ''} sent to your coordinator. They'll confirm before anything is final.` });
      setAvAdd([]); setNote(''); setGuests(d.guests ?? ''); setCourses({ ...(d.courses || {}) });
      await reload();
    } catch (e2) { setMsg({ ok: false, text: e2.message }); }
    setBusy(false);
  };
  return (
    <div className="client-wrap single">
      <div className="stack">
        <div className="gsec">
          <div className="eyebrow">{data.title}</div>
          <h2 style={{ margin: '8px 0 4px' }}>Your event details</h2>
          <p className="muted small" style={{ marginTop: 0 }}>As confirmed by your coordinator.</p>
          <dl className="kv">
            <dt>Date</dt><dd>{d.date}</dd>
            <dt>Guests</dt><dd>{d.guests}</dd>
            <dt>Space</dt><dd>{d.space}</dd>
            <dt>Menu</dt><dd>{d.menu_style}{courseNames.length > 0 && <div className="small muted">{courseNames.map((c) => `${c}: ${d.courses[c]}`).join(' · ')}</div>}</dd>
            <dt>AV</dt><dd>{(d.av || []).join(' · ') || 'None'}</dd>
          </dl>
        </div>

        <form className="gsec" onSubmit={submit}>
          <h3>Request a change</h3>
          <p className="muted small" style={{ marginTop: 0 }}>Your coordinator reviews and confirms every change.</p>
          <div className="grid2" style={{ gap: 14 }}>
            <label className="field"><span>Guest count</span>
              <input className="input" type="number" min="1" max="2000" value={guests} onChange={(e) => setGuests(e.target.value)} disabled={busy} />
            </label>
            {courseNames.map((c) => (
              <label className="field" key={c}><span>{c}</span>
                <select className="input" value={courses[c]} onChange={(e) => setCourses({ ...courses, [c]: e.target.value })} disabled={busy}>
                  {[...new Set([d.courses[c], ...(opts.courses[c] || [])])].map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
            ))}
          </div>
          {avAvailable.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <label className="field"><span>Add an AV package</span></label>
              <div className="row" style={{ gap: 6 }}>
                {avAvailable.map((a) => <button type="button" key={a} className={`chip ${avAdd.includes(a) ? 'on' : ''}`} disabled={busy} onClick={() => setAvAdd((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a]))}>{avAdd.includes(a) ? '✓ ' : '+ '}{a.replace(/\s*\(per [^)]*\)/i, '')}</button>)}
              </div>
            </div>
          )}
          <label className="field" style={{ marginTop: 14 }}><span>Note for your coordinator (optional)</span>
            <textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
          </label>
          <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
            <button className="btn brass" disabled={busy || !dirty}>{busy ? <><span className="spinner" /> Sending…</> : 'Send changes to my coordinator'}</button>
          </div>
          {msg && <div className={msg.ok ? 'okbox' : 'flagbox'} style={{ marginTop: 10 }}>{msg.text}</div>}
        </form>

        {changeReqs.length > 0 && (
          <div className="gsec">
            <h3>Your change requests</h3>
            {changeReqs.map((r) => (
              <div key={r.id} className="change-req">
                <div className="spread">
                  <span className="small muted">Sent {fmtWhen(r.created_at)}</span>
                  {r.confirmed_at
                    ? <span className="pill good">✓ Confirmed by {r.confirmed_by || 'your coordinator'} · {fmtWhen(r.confirmed_at)}</span>
                    : <span className="pill warn">Pending · awaiting your coordinator</span>}
                </div>
                <ul className="change-list">{(r.changes || []).map((c, i) => (
                  <li key={i}><b>{c.field === 'AV' ? 'AV' : c.field.replace(/^Menu: /, '')}</b>
                    {c.field === 'AV' ? <span>{c.after}</span> : <span><s className="muted">{c.before}</s> → {c.after}</span>}</li>
                ))}</ul>
              </div>
            ))}
          </div>
        )}
        <p className="small muted" style={{ textAlign: 'center' }}>Sample data for this demo. Your coordinator confirms every change before it is final.</p>
      </div>
    </div>
  );
}

export default function ClientPortal({ token, view }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);
  const guideRef = useRef(null);
  const load = () => api(`/c/${token}`).then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); document.title = 'Your event · Fitler Club'; }, [token]);
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2600); load(); };

  // Website-style header (navy, wordmark centred, spaced capitals either side) and a navy title band.
  const header = (
    <div className="client-top">
      <span className="side">Private Events</span>
      <Mark word />
      <span className="side r">Planning Concierge</span>
    </div>
  );
  const band = (
    <div className="client-band">
      <div className="sub">Plan your event</div>
      <div className="tag">Every detail handled, so you can enjoy every moment.</div>
    </div>
  );
  const footer = (
    <footer className="footer-note">Fitler Club · Private Events · 24 S 24th Street, Philadelphia · events@fitlerclub.com · 215-575-9092<span className="arrow-rule" /></footer>
  );
  if (err) return <div className="client">{header}{band}<div className="client-wrap single"><div className="card"><h2>This link isn't available</h2><p className="muted">Please contact your coordinator for a fresh link.</p></div></div></div>;
  if (!data) return <div className="client">{header}{band}<div className="client-wrap single"><span className="spinner dark" /></div></div>;

  if (data.locked) {
    return (
      <div className="client">{header}{band}
        <div className="client-wrap single"><div className="locked">
          <div className="eyebrow" style={{ justifyContent: 'center', display: 'flex' }}>Coming soon</div>
          <h1 style={{ marginTop: 12 }}>Your planning space</h1>
          <p className="lead">Your private planning space opens as soon as your event is booked. Your coordinator will send you the link.</p>
          <p className="small muted" style={{ marginTop: 26 }}>Questions in the meantime? events@fitlerclub.com · 215-575-9092</p>
        </div></div>
        {footer}
      </div>
    );
  }
  const notYet = !['concierge_sent', 'intake_complete', 'in_review', 'guide_shared'].includes(data.status);
  const inReview = data.intake_submitted && data.status !== 'guide_shared';
  const savePdf = async () => {
    setSaving(true);
    try {
      const pdf = await makePdf(guideRef.current, data);
      const { pdfFilename } = await import('../pdf.js');
      pdf.save(pdfFilename(data.title));
    } catch { window.print(); }
    setSaving(false);
  };
  const sendPicks = async (names) => {
    await api(`/c/${token}/request`, { method: 'POST', body: { kind: 'change', body: `I'd like these extras included in my proposal: ${names.join(', ')}.`, selections: names } });
    flash('Your picks were sent to your coordinator');
  };

  return (
    <div className="client">
      {header}
      {!(view !== 'changes' && data.status === 'guide_shared' && data.guide) && band}
      {notYet && <div className="client-wrap single"><div className="locked"><h1>Your planning space</h1><p className="lead">It opens as soon as your event is booked.</p></div></div>}
      {data.status === 'concierge_sent' && (
        <div className="client-wrap">
          <Intake token={token} data={data} onDone={load} />
          <FaqPanel token={token} />
        </div>
      )}
      {inReview && (
        <div className="client-wrap">
          <div className="chat" style={{ minHeight: 0, textAlign: 'center', padding: '44px 24px' }}>
            <div className="eyebrow">Thank you</div>
            <h1 style={{ margin: '8px 0' }}>Your guide is with your coordinator</h1>
            <p className="muted" style={{ maxWidth: 480, margin: '0 auto' }}>We've turned your answers into a personalized planning guide. Your coordinator is reviewing it now and will share it with you shortly. In the meantime, ask the concierge anything.</p>
          </div>
          <FaqPanel token={token} />
        </div>
      )}
      {view === 'changes' && data.status === 'guide_shared' && data.details && <ChangesPage token={token} data={data} reload={load} />}
      {view !== 'changes' && data.status === 'guide_shared' && data.guide && (
        <>
          <div ref={guideRef}><GuideView guide={data.guide} contactName={data.contact?.name} interactive onSendSelections={sendPicks} /></div>
          <div className="client-wrap">
            <div className="stack">
              {data.requests.length > 0 && (
                <div className="gsec no-print">
                  <h3>Your questions & requests</h3>
                  {data.requests.map((r) => (
                    <div key={r.id} className="check" style={{ display: 'block' }}>
                      <div className="row" style={{ gap: 8 }}><span className="pill">{r.kind === 'change' ? 'Change' : 'Question'}</span><span>{r.body}</span></div>
                      <div className="small" style={{ marginTop: 6, color: r.answer || r.applied ? 'var(--good)' : 'var(--slate)' }}>{r.answer ? `Coordinator: ${r.answer}` : r.applied ? '✓ Confirmed by your coordinator' : r.status === 'open' ? 'With your coordinator' : 'Handled by your coordinator'}</div>
                    </div>
                  ))}
                </div>
              )}
              <RequestBox token={token} onSent={flash} />
              {data.email_enabled && <EmailGuide token={token} data={data} guideRef={guideRef} onSent={load} />}
              <div className="share-row no-print">
                <button className="btn ghost" onClick={savePdf} disabled={saving}>{saving ? <><span className="spinner dark" /> Preparing PDF…</> : 'Save as PDF'}</button>
              </div>
              <p className="small muted" style={{ textAlign: 'center' }}>Listed prices are Fitler Club's event menu prices. Your coordinator confirms every detail, and pricing, in your proposal and contract.</p>
            </div>
            <FaqPanel token={token} />
          </div>
        </>
      )}
      {footer}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
