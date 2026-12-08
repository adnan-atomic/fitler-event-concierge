import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, navigate, timeAgo } from '../api.js';
import { checkText, checkGuide } from '../../shared/guardrails.js';
import { SAMPLE_CHANGE_EMAIL } from '../../shared/samples.js';
import { Actor, FitPill, Stepper, Flags, BeoView, GuideView, LaterTag } from '../components/ui.jsx';

const lines = (arr) => (arr || []).join('\n');
const unlines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

function InquiryTab({ e, reload, flash }) {
  const [reply, setReply] = useState(e.reply_draft || '');
  const [busy, setBusy] = useState('');
  const flags = useMemo(() => checkText(reply), [reply]);
  const t = e.triage || {};
  const x = t.extracted || {};
  const link = `${window.location.origin}/c/${e.client_token}`;

  const send = async () => {
    setBusy('send');
    try { await api(`/events/${e.id}/send-reply`, { method: 'POST', body: { reply } }); flash('Reply sent (logged; email sending is off in the prototype)'); reload(); }
    catch (err) { flash(err.message); } finally { setBusy(''); }
  };
  const sendProposal = async () => {
    setBusy('proposal');
    try { await api(`/events/${e.id}/send-proposal`, { method: 'POST' }); flash('Marked as proposal sent'); reload(); }
    catch (err) { flash(err.message); } finally { setBusy(''); }
  };
  const markBooked = async () => {
    setBusy('booked');
    try { await api(`/events/${e.id}/mark-booked`, { method: 'POST' }); flash('Booked: the client can now open their planning concierge'); reload(); }
    catch (err) { flash(err.message); } finally { setBusy(''); }
  };
  const PROPOSAL_LINE = 'Once you book, you will get access to your Fitler Club planning concierge: a private page to share your event details, see your plan in one place and send us any changes.';
  const retriage = async () => {
    setBusy('triage');
    try { const r = await api(`/events/${e.id}/triage`, { method: 'POST' }); flash(`Re-triaged (${r.engine})`); reload(); }
    catch (err) { flash(err.message); } finally { setBusy(''); }
  };

  return (
    <div className="grid2" style={{ gridTemplateColumns: '1fr 1.15fr' }}>
      <div className="stack">
        <div className="card">
          <div className="spread"><h3>Inquiry</h3><span className="small muted">{timeAgo(e.created_at)} · via Tripleseat (simulated)</span></div>
          <div className="quote">{e.inquiry_text}</div>
          <div className="row" style={{ gap: 6, marginTop: 12 }}>
            {x.event_type && <span className="pill brass">{x.event_type}</span>}
            {x.guests && <span className="pill">{x.guests} guests</span>}
            {x.date && <span className="pill">{x.date}</span>}
            {x.format && <span className="pill">{x.format}</span>}
            {x.budget && <span className="pill">Budget {x.budget}</span>}
            {x.is_member && <span className="pill good">Member</span>}
          </div>
        </div>
        <div className="card">
          <div className="spread"><div className="row" style={{ gap: 8 }}><h3>Is it worth pursuing?</h3><LaterTag /></div>{t.fit && <FitPill fit={t.fit} />}</div>
          {(t.signals || []).map((s, i) => <div className="signal" key={i}><span className={`dot ${s.tone}`} style={{ marginTop: 7 }} /><div><b>{s.label}</b> {s.value}</div></div>)}
          <p className="small muted" style={{ marginBottom: 0 }}>Uses your criteria: space availability, the minimum, membership and lead time. You make the call.</p>
        </div>
        <div className="card">
          <div className="row" style={{ gap: 8, marginBottom: 12 }}><h3 style={{ margin: 0 }}>Suggested spaces</h3><LaterTag /></div>
          {(t.spaces || []).map((s, i) => (
            <div key={i} className="signal"><span className="pill brass" style={{ minWidth: 26, justifyContent: 'center' }}>{i + 1}</span><div><b style={{ minWidth: 0 }}>{s.name}</b> <span className="muted">· up to {s.capacity}</span><div className="small muted">{s.reason}</div></div></div>
          ))}
          <p className="small muted" style={{ marginBottom: 0 }}>Availability is not checked here. Confirm in Tripleseat.</p>
        </div>
      </div>

      <div className="stack">
        <div className="card">
          <div className="spread">
            <h3>Personal reply</h3>
            <div className="row" style={{ gap: 8 }}>
              <LaterTag />
              <span className="pill brass">AI draft, your voice</span>
              {e.status === 'inquiry' && <button className="btn ghost sm" onClick={retriage} disabled={!!busy}>{busy === 'triage' ? <span className="spinner dark" /> : 'Redraft'}</button>}
            </div>
          </div>
          <textarea className={`input ${flags.length ? 'flagged' : ''}`} rows={14} value={reply} onChange={(ev) => setReply(ev.target.value)} disabled={e.status !== 'inquiry'} />
          <div style={{ marginTop: 10 }}><Flags flags={flags} /></div>
          <div className="spread" style={{ marginTop: 12 }}>
            <span className="small muted">Pre-contract stays personal: you edit and send. Nothing goes out automatically.</span>
            {e.status === 'inquiry'
              ? <button className="btn" disabled={!!flags.length || !!busy} onClick={send}>{busy === 'send' ? <span className="spinner" /> : 'Send reply'}</button>
              : <span className="pill good">✓ Sent</span>}
          </div>
        </div>

        {e.status !== 'inquiry' && (
          <div className="card">
            <h3>Proposal and booking</h3>
            {e.event_type !== 'corporate' && <div className="notice" style={{ marginBottom: 12 }}>The concierge covers corporate events for now. Handle this event personally.</div>}
            {e.status === 'replied' && (
              <>
                <p className="muted" style={{ marginTop: 0 }}>Send the proposal from Tripleseat as usual. Add this line so the client hears about the concierge; they get access only once they book.</p>
                <div className="quote" style={{ fontSize: 16 }}>{PROPOSAL_LINE}</div>
                <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
                  <button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(PROPOSAL_LINE); flash('Line copied'); }}>Copy line</button>
                  <button className="btn" onClick={sendProposal} disabled={!!busy}>{busy === 'proposal' ? <span className="spinner" /> : 'Mark proposal sent'}</button>
                </div>
              </>
            )}
            {e.status === 'proposal_sent' && (
              <>
                <div className="row"><span className="pill good">✓ Proposal sent</span><span className="small muted">The client knows about the concierge but can't open it yet.</span></div>
                <p className="muted">When the client signs, mark the event as booked. That opens their planning concierge.</p>
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn" onClick={markBooked} disabled={!!busy || e.event_type !== 'corporate'}>{busy === 'booked' ? <span className="spinner" /> : 'Mark booked & open client access'}</button>
                </div>
              </>
            )}
            {!['replied', 'proposal_sent'].includes(e.status) && (
              <div className="stack">
                <div className="row"><span className="pill good">✓ Booked</span><span className="small muted">{e.intake?.submitted_at ? `Client completed the concierge ${timeAgo(e.intake.submitted_at)}` : 'Client access is open; waiting for the client'}</span></div>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input className="input" readOnly value={link} onFocus={(ev) => ev.target.select()} />
                  <button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(link); flash('Link copied'); }}>Copy</button>
                  <a className="btn sm" href={`/c/${e.client_token}`} target="_blank" rel="noreferrer">Open as client ↗</a>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function GuideTab({ e, reload, flash }) {
  const [g, setG] = useState(e.guide);
  const [mode, setMode] = useState(e.status === 'guide_shared' ? 'preview' : 'edit');
  const [busy, setBusy] = useState('');
  const [override, setOverride] = useState('');
  const flags = useMemo(() => (g ? checkGuide(g) : []), [g]);
  if (!g) {
    return <div className="card"><h3>No guide yet</h3><p className="muted">The planning guide is drafted automatically when the booked client finishes the concierge{e.status === 'concierge_sent' ? '. Their access is open.' : '.'}</p>
      {e.status === 'concierge_sent' && <a className="btn sm" href={`/c/${e.client_token}`} target="_blank" rel="noreferrer">Open the client concierge ↗</a>}</div>;
  }
  const setSec = (i, patch) => setG({ ...g, sections: g.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const save = async () => { setBusy('save'); try { await api(`/events/${e.id}`, { method: 'PATCH', body: { guide: g } }); flash('Draft saved'); } finally { setBusy(''); } };
  const approve = async () => {
    setBusy('approve');
    try {
      await api(`/events/${e.id}/approve`, { method: 'POST', body: { guide: g, override_note: flags.length ? override : undefined } });
      flash('Guide approved and shared with the client'); reload();
    } catch (err) { flash(err.data?.flags ? 'Blocked by guardrails' : err.message); } finally { setBusy(''); }
  };
  const regen = async () => { setBusy('regen'); try { const r = await api(`/events/${e.id}/generate`, { method: 'POST' }); flash(`Redrafted (${r.engine})`); reload(); } catch (err) { flash(err.message); } finally { setBusy(''); } };
  const shared = e.status === 'guide_shared';

  return (
    <div className="stack">
      <div className="card tight" style={{ position: 'sticky', top: 70, zIndex: 5 }}>
        <div className="spread">
          <div className="row">
            {['edit', 'preview'].map((m) => <button key={m} className={`chip ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)}>{m === 'edit' ? 'Review & edit' : 'Preview as client'}</button>)}
            {shared ? <span className="pill good">✓ Shared with client</span> : <span className="pill warn">Awaiting your approval</span>}
          </div>
          <div className="row">
            {!shared && <button className="btn ghost sm" onClick={regen} disabled={!!busy}>{busy === 'regen' ? <span className="spinner dark" /> : 'Redraft with AI'}</button>}
            <button className="btn ghost sm" onClick={save} disabled={!!busy}>Save draft</button>
            <button className="btn brass sm" onClick={approve} disabled={!!busy || (flags.length > 0 && override.trim().length < 5)}>
              {busy === 'approve' ? <span className="spinner" /> : shared ? 'Re-share updated guide' : 'Approve & share with client'}
            </button>
          </div>
        </div>
        <div style={{ marginTop: 10 }}><Flags flags={flags} compact /></div>
        {flags.length > 0 && <input className="input" style={{ marginTop: 8 }} placeholder="To share anyway, note why these flags are acceptable (logged)" value={override} onChange={(ev) => setOverride(ev.target.value)} />}
      </div>

      {mode === 'preview' ? <GuideView guide={g} contactName={e.contact?.name} /> : (
        <div className="stack">
          <div className="notice">Every edit is checked live against the client's “never” list. Try typing <i>“Great news, your date is confirmed”</i> into any section.</div>
          <div className="card">
            <label className="field"><span>Title</span><input className="input" value={g.title} onChange={(ev) => setG({ ...g, title: ev.target.value })} /></label>
            <label className="field" style={{ marginTop: 10 }}><span>Introduction</span><textarea className={`input ${checkText(g.intro).length ? 'flagged' : ''}`} rows={3} value={g.intro} onChange={(ev) => setG({ ...g, intro: ev.target.value })} /></label>
          </div>
          <div className="grid2">
            {g.sections.map((s, i) => {
              const bad = checkText(`${s.heading}\n${s.body}\n${lines(s.items)}`).length > 0;
              return (
                <div className="card" key={s.id} style={bad ? { borderColor: 'var(--bad)' } : null}>
                  <input className="input" style={{ fontFamily: 'var(--display)', fontSize: 14, letterSpacing: '.14em', textTransform: 'uppercase', border: 0, padding: '0 0 6px' }} value={s.heading} onChange={(ev) => setSec(i, { heading: ev.target.value })} />
                  <textarea className="input" rows={2} value={s.body} onChange={(ev) => setSec(i, { body: ev.target.value })} placeholder="Short paragraph" />
                  <textarea className="input" style={{ marginTop: 8 }} rows={Math.min(8, Math.max(3, (s.items || []).length + 1))} value={lines(s.items)} onChange={(ev) => setSec(i, { items: ev.target.value.split('\n') })} placeholder="One point per line" onBlur={(ev) => setSec(i, { items: unlines(ev.target.value) })} />
                </div>
              );
            })}
          </div>
          <div className="grid2">
            <div className="card"><h3>Decisions needed from the client</h3>
              <textarea className="input" rows={6} value={lines(g.decisions.map((d) => d.text))} onChange={(ev) => setG({ ...g, decisions: ev.target.value.split('\n').map((t, i) => ({ id: `d${i + 1}`, text: t })) })} /></div>
            <div className="card"><h3>Next steps</h3>
              <textarea className="input" rows={6} value={lines(g.next_steps.map((n) => `${n.owner}: ${n.text}`))}
                onChange={(ev) => setG({ ...g, next_steps: ev.target.value.split('\n').map((l) => { const [o, ...r] = l.split(':'); return r.length ? { owner: o.trim(), text: r.join(':').trim() } : { owner: 'Fitler Club', text: l }; }) })} />
              <div className="small muted">Format: “You: …” or “Fitler Club: …”</div></div>
          </div>
        </div>
      )}
    </div>
  );
}

// Coordinators can download a draft plan PDF at any stage. It is marked DRAFT on every page and is never shared.
function DraftPdfButton({ e, flash }) {
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (busy) return;
    setBusy(true);
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-12000px;top:0;width:1100px;background:#F0EBDB;';
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      const plan = await api(`/events/${e.id}/draft-plan`);
      root.render(<GuideView guide={plan.guide} contactName={plan.contact_name} draft />);
      await new Promise((r) => setTimeout(r, 400));
      try { await document.fonts.ready; } catch {}
      const { buildGuidePdf, pdfFilename } = await import('../pdf.js');
      const pdf = await buildGuidePdf(host.firstElementChild, { title: plan.title, contactName: plan.contact_name, draft: true, basis: plan.basis });
      pdf.save(pdfFilename(plan.title, true));
      flash('Draft plan PDF downloaded (marked DRAFT, not shared with the client)');
    } catch (err) { flash(err.message || 'Could not create the draft PDF'); }
    finally { root.unmount(); host.remove(); setBusy(false); }
  };
  return <button className="btn ghost sm" onClick={make} disabled={busy} title="A draft of the plan as it stands, for internal use">{busy ? <><span className="spinner dark" /> Preparing draft…</> : 'Draft plan PDF'}</button>;
}

function BriefTab({ e, reload, flash }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [applying, setApplying] = useState(false);
  if (!e.brief) return <div className="card"><h3>No brief yet</h3><p className="muted">The internal brief and BEO draft are produced from the client's concierge answers.</p></div>;
  const b = e.brief;
  // Briefing fields come from the same plan as the BEO (space, setup, meals, parking match exactly).
  const rows = [['Event type', b.event_type], ['Guest count', b.guest_count], ['Date', b.date_window], ['Space', b.space || b.space_preference], ['Setup', b.setup], ['Meals', b.meals || b.fnb_direction], ['Bar', b.bar], ['Dietary', b.dietary],
    ['AV needs', b.av_needs], ['Extras requested', b.extras], ['Timeline', b.timeline], ['Guest arrival (client)', b.guest_arrival], ['Parking', b.parking], ['Approvers', b.approvers], ['Budget', b.budget], ['Open questions', b.open_questions], ['Client notes', b.client_notes]].filter(([, v]) => v !== undefined && v !== '');
  const check = async () => {
    setBusy(true);
    try { const r = await api(`/events/${e.id}/check-change`, { method: 'POST', body: { message: msg } }); setResult(r.request); reload(true); }
    catch (err) { flash(err.message); } finally { setBusy(false); }
  };
  const apply = async () => {
    if (applying) return;
    setApplying(true);
    try { await api(`/requests/${result.id}/apply`, { method: 'POST' }); flash('Change confirmed. Update the proposal or BEO in Tripleseat.'); setResult(null); setMsg(''); await reload(); } catch (err) { flash(err.message); } finally { setApplying(false); }
  };
  return (
    <div className="grid2" style={{ gridTemplateColumns: '1fr 1.2fr' }}>
      <div className="stack">
        <div className="card">
          <div className="spread"><h3>Internal briefing</h3><span className="pill brass">From the concierge</span></div>
          <dl className="kv">{rows.filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{String(v)}</dd></React.Fragment>)}</dl>
        </div>
        <div className="card">
          <div className="row" style={{ gap: 8, marginBottom: 12 }}><h3 style={{ margin: 0 }}>Check a client message against the BEO</h3><LaterTag /></div>
          <p className="small muted" style={{ marginTop: 0 }}>Paste an email or call note. AI flags anything that differs from the BEO and routes it to the right team.</p>
          <textarea className="input" rows={5} value={msg} onChange={(ev) => setMsg(ev.target.value)} placeholder="Paste the client's latest email…" />
          <div className="spread" style={{ marginTop: 10 }}>
            <button className="chip" onClick={() => setMsg(SAMPLE_CHANGE_EMAIL)}>Use sample email</button>
            <button className="btn brass sm" disabled={!msg.trim() || busy} onClick={check}>{busy ? <><span className="spinner" /> Checking…</> : 'Check against BEO'}</button>
          </div>
          {result && <div style={{ marginTop: 14 }}><Mismatches analysis={result.analysis} /><button className="btn sm" style={{ marginTop: 10 }} onClick={apply} disabled={applying || !result.analysis?.mismatches?.length}>{applying ? <><span className="spinner" /> Confirming…</> : 'Confirm change'}</button></div>}
        </div>
      </div>
      <div><BeoView later beo={e.beo} changed={e.beo?.revision > 1 ? (e.beo.changed || []) : []} /></div>
    </div>
  );
}

function Mismatches({ analysis }) {
  if (!analysis) return null;
  const mm = analysis.mismatches || [];
  return (
    <div className="stack">
      <div className={mm.length ? 'flagbox' : 'okbox'} style={mm.length ? { background: 'var(--warn-bg)', borderColor: 'transparent', color: 'var(--warn)' } : null}><b>{analysis.summary}</b></div>
      {mm.length > 0 && (
        <table className="t">
          <thead><tr><th>What changed</th><th>On BEO</th><th>Client now says</th><th>Notify</th></tr></thead>
          <tbody>{mm.map((m, i) => (
            <tr key={i}>
              <td><b>{m.field}</b><div className="small muted">{m.note}</div></td>
              <td>{m.current}</td>
              <td><span className={`pill ${m.severity === 'high' ? 'bad' : 'warn'}`}>{m.requested}</span></td>
              <td><div className="row" style={{ gap: 4 }}>{(m.departments || []).map((d) => <span className="pill info" key={d}>{d}</span>)}</div></td>
            </tr>))}
          </tbody>
        </table>
      )}
      {analysis.suggested_reply && <div><div className="small muted" style={{ marginBottom: 4 }}>Suggested reply (edit before sending)</div><div className="quote" style={{ fontStyle: 'normal' }}>{analysis.suggested_reply}</div></div>}
    </div>
  );
}

const fmtWhen = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const fieldLabel = (f) => (f.startsWith('Menu: ') ? `Menu · ${f.slice(6)} course` : f === 'AV' ? 'AV package' : f);

// One row per changed field: what changed, before → after, who asked and when, and whether it is confirmed.
function ChangeLog({ e, changes, busyId, onConfirm }) {
  const rows = changes.flatMap((r) => (r.analysis?.mismatches || []).map((m, i) => ({ r, m, first: i === 0, span: r.analysis.mismatches.length })));
  return (
    <div className="card">
      <div className="spread">
        <div><h3 style={{ marginBottom: 2 }}>Change log</h3><div className="small muted">Every module selection and change a client sends, with the before and after. Nothing is final for the client until you confirm it.</div></div>
        <a className="btn ghost sm" href={`/c/${e.client_token}/changes`} target="_blank" rel="noreferrer">Client change page ↗</a>
      </div>
      {rows.length === 0 ? <p className="muted" style={{ marginBottom: 0 }}>No changes requested yet.</p> : (
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="t changelog">
            <thead><tr><th>What changed</th><th>Before</th><th>After</th><th>Requested by</th><th>When</th><th>Status</th></tr></thead>
            <tbody>{rows.map(({ r, m, first, span }, i) => (
              <tr key={i} className={first ? 'group-start' : ''}>
                <td>{first && r.analysis?.module_title && <div className="eyebrow" style={{ display: 'flex', fontSize: 10, marginBottom: 6 }}>Module · {r.analysis.module_title}</div>}<b>{fieldLabel(m.field)}</b>{m.note && <div className="small muted">{m.note}</div>}</td>
                <td className="muted">{m.field === 'AV' ? '—' : m.current}</td>
                <td><b>{m.field === 'AV' ? m.requested.replace(/^Add /, '+ ') : m.requested}</b></td>
                {first && <td rowSpan={span}>{r.analysis?.requested_by || (r.source === 'client_portal' ? e.contact?.name || 'Client' : 'Coordinator (pasted email)')}<div className="small muted">{r.source === 'client_portal' ? 'Client' : 'From an email'}</div></td>}
                {first && <td rowSpan={span} className="small">{fmtWhen(r.created_at)}</td>}
                {first && <td rowSpan={span}>
                  {r.analysis?.applied_at
                    ? <><span className="pill good">✓ Confirmed</span><div className="small muted" style={{ marginTop: 4 }}>by {r.analysis.applied_by || 'Coordinator'}<br />{fmtWhen(r.analysis.applied_at)}</div></>
                    : r.status === 'open'
                      ? <><span className="pill warn">Pending</span><div style={{ marginTop: 8 }}><button className="btn brass sm" disabled={!!busyId} onClick={() => onConfirm(r)}>{busyId === r.id ? <><span className="spinner" /> Confirming…</> : 'Confirm change'}</button></div></>
                      : <span className="pill">Closed</span>}
                </td>}
              </tr>))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted" style={{ marginBottom: 0, marginTop: 12 }}>After confirming, update the proposal or BEO in Tripleseat as usual. This tool does not write to Tripleseat or HubSpot.</p>
    </div>
  );
}

function RequestsTab({ e, requests, reload, flash }) {
  const [answers, setAnswers] = useState({});
  const [busyId, setBusyId] = useState(null);
  const resolve = async (r) => {
    try { await api(`/requests/${r.id}/resolve`, { method: 'POST', body: { answer: answers[r.id] } }); flash(answers[r.id] ? 'Answer sent to the client guide' : 'Resolved'); reload(); }
    catch (err) { flash(err.status === 409 ? 'Answer blocked by guardrails. Rephrase it.' : err.message); }
  };
  const apply = async (r) => {
    if (busyId) return;
    setBusyId(r.id);
    try { await api(`/requests/${r.id}/apply`, { method: 'POST' }); flash('Change confirmed. Update the proposal or BEO in Tripleseat.'); await reload(); } catch (err) { flash(err.message); } finally { setBusyId(null); }
  };
  const changes = requests.filter((r) => r.kind !== 'question' && r.analysis?.mismatches?.length);
  const others = requests.filter((r) => !changes.includes(r));
  return (
    <div className="stack">
      <ChangeLog e={e} changes={changes} busyId={busyId} onConfirm={apply} />
      {others.length > 0 && <h3 style={{ marginTop: 22 }}>Questions & other requests</h3>}
      {others.map((r) => {
        const aFlags = checkText(answers[r.id] || '');
        return (
          <div className="card" key={r.id}>
            <div className="spread">
              <div className="row" style={{ gap: 8 }}>
                <span className={`pill ${r.kind === 'question' ? 'info' : 'brass'}`}>{r.kind === 'email' ? 'Client email' : r.kind === 'change' ? 'Change request' : 'Question'}</span>
                <span className="small muted">{r.source === 'client_portal' ? 'From the client guide' : 'Pasted by coordinator'} · {timeAgo(r.created_at)}</span>
              </div>
              <span className={`pill ${r.status === 'open' ? 'warn' : 'good'}`}>{r.status}</span>
            </div>
            <div className="quote" style={{ marginTop: 10 }}>{r.body}</div>
            {r.analysis?.selections && <div className="row" style={{ marginTop: 10, gap: 6 }}><span className="small muted">Add-ons picked:</span>{r.analysis.selections.map((s) => <span className="pill brass" key={s}>{s}</span>)}</div>}
            {r.analysis?.mismatches && <div style={{ marginTop: 12 }}><Mismatches analysis={r.analysis} /></div>}
            {r.analysis?.answer && <div className="okbox" style={{ marginTop: 10 }}><b>Your answer:</b> {r.analysis.answer}</div>}
            {r.status === 'open' && (
              <div style={{ marginTop: 12 }}>
                {r.kind === 'question' ? (
                  <>
                    <textarea className={`input ${aFlags.length ? 'flagged' : ''}`} rows={3} placeholder="Write your answer. It appears in the client's guide." value={answers[r.id] || ''} onChange={(ev) => setAnswers({ ...answers, [r.id]: ev.target.value })} />
                    {aFlags.length > 0 && <div style={{ marginTop: 8 }}><Flags flags={aFlags} compact /></div>}
                    <div className="row" style={{ marginTop: 8, justifyContent: 'flex-end' }}><button className="btn sm" disabled={!answers[r.id]?.trim() || aFlags.length > 0} onClick={() => resolve(r)}>Send answer</button></div>
                  </>
                ) : (
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {r.analysis?.mismatches?.length > 0 && <button className="btn sm" disabled={!!busyId} onClick={() => apply(r)}>{busyId === r.id ? <><span className="spinner" /> Confirming…</> : 'Confirm change'}</button>}
                    <button className="btn ghost sm" onClick={() => resolve(r)}>Mark resolved</button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function EventWorkspace({ id, flash }) {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState(null);
  const load = (keepTab) => api(`/events/${id}`).then((r) => {
    setD(r);
    if (!keepTab && !tab) {
      const s = r.event.status;
      const open = r.requests.filter((x) => x.status === 'open').length;
      setTab(s === 'in_review' || s === 'intake_complete' ? 'guide' : s === 'guide_shared' ? (open ? 'requests' : 'brief') : 'inquiry');
    }
  }).catch((e) => flash(e.message));
  useEffect(() => { load(); }, [id]);
  if (!d) return <div className="page"><span className="spinner dark" /></div>;
  const e = d.event;
  const isChange = (r) => r.kind !== 'question' && r.analysis?.mismatches?.length;
  const openChanges = d.requests.filter((r) => r.status === 'open' && isChange(r)).length;
  const openOther = d.requests.filter((r) => r.status === 'open' && !isChange(r)).length;
  const tabs = [['inquiry', 'Inquiry & reply'], ['guide', 'Planning guide'], ['brief', 'Brief & BEO'], ['requests', `Change log${openChanges ? ` (${openChanges})` : ''}${openOther ? ` · ${openOther} question${openOther > 1 ? 's' : ''}` : ''}`], ['activity', 'Activity log']];

  return (
    <main className="page">
      <a href="/" className="small" onClick={(ev) => { ev.preventDefault(); navigate('/'); }}>← Pipeline</a>
      <div className="spread" style={{ marginTop: 8 }}>
        <div>
          <h1>{e.title}</h1>
          <div className="muted" style={{ marginTop: 4 }}>{e.contact?.name}{e.contact?.company ? ` · ${e.contact.company}` : ''}{e.contact?.email ? ` · ${e.contact.email}` : ''} {e.contact?.is_member && <span className="pill good" style={{ marginLeft: 6 }}>Member</span>}</div>
        </div>
        <DraftPdfButton e={e} flash={flash} />
      </div>
      <Stepper status={e.status} />
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'inquiry' && <InquiryTab key={e.updated_at} e={e} reload={load} flash={flash} />}
      {tab === 'guide' && <GuideTab key={e.updated_at} e={e} reload={load} flash={flash} />}
      {tab === 'brief' && <BriefTab e={e} reload={load} flash={flash} />}
      {tab === 'requests' && <RequestsTab e={e} requests={d.requests} reload={load} flash={flash} />}
      {tab === 'activity' && (
        <div className="card"><ul className="activity">{d.activity.map((a) => (
          <li key={a.id}><Actor actor={a.actor} /><div style={{ flex: 1 }}><div>{a.action}</div>
            <div className="small muted">{new Date(a.created_at).toLocaleString()}{a.detail?.engine ? ` · engine: ${a.detail.engine}` : ''}{a.detail?.ms ? ` · ${(a.detail.ms / 1000).toFixed(1)}s` : ''}{a.detail?.override_note ? ` · override: “${a.detail.override_note}”` : ''}</div></div></li>))}
        </ul></div>
      )}
    </main>
  );
}
