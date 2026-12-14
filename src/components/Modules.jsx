import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { KB, priceText, sortCourses } from '../../shared/kb.js';
import { MODULES, missingFields, show } from '../../shared/modules.js';

const STATUS = { not_started: 'Not started', pending: 'Awaiting your coordinator', confirmed: 'Confirmed' };

// The client side as four guided modules with a progress tracker (Dhawal, Dec 7).
// The client sends each module; the coordinator confirms it. Until then it shows as awaiting, never as confirmed.
export default function Modules({ token, data, onSaved, welcome }) {
  const view = data.modules || [];
  const firstOpen = view.findIndex((m) => m.status === 'not_started');
  const [active, setActive] = useState(firstOpen >= 0 ? firstOpen : 0);
  const [editing, setEditing] = useState(firstOpen >= 0);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const first = (data.contact?.name || '').split(' ')[0];
  const def = MODULES[active];
  const cur = view[active] || {};

  const initial = useMemo(() => {
    const base = cur.pending || cur.confirmed || {};
    if (def.id === 'space' && !base.space_id && data.suggested_space) return { ...base, space_id: data.suggested_space };
    return { ...base };
  }, [active, data]);
  useEffect(() => { setForm(initial); }, [initial]);

  const go = (i) => { setActive(i); setMsg(null); setEditing(view[i]?.status === 'not_started'); };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const missing = missingFields(def.id, form);
  // Sending the last unsent module drafts the planning guide (about 20 seconds), so say so while it works (Dhawal, Dec 9).
  const lastToSend = data.status === 'concierge_sent' && view.every((m, i) => i === active || m.status !== 'not_started');
  const confirmedCount = view.filter((m) => m.status === 'confirmed').length;
  const pendingCount = view.filter((m) => m.status === 'pending').length;

  const send = async () => {
    if (missing.length) { setMsg({ ok: false, text: `Please add: ${missing.join(', ')}` }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await api(`/c/${token}/module`, { method: 'POST', body: { module: def.id, values: form } });
      await onSaved();
      const nextOpen = view.findIndex((m, i) => i !== active && m.status === 'not_started');
      if (r.drafted) setMsg({ ok: true, text: 'All four modules are with your coordinator. They will confirm each one and prepare your planning guide.' });
      else setMsg({ ok: true, text: `${def.title} sent to your coordinator. Nothing is final until they confirm it.` });
      if (nextOpen >= 0) { setActive(nextOpen); setEditing(true); } else setEditing(false);
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };

  return (
    <section className="modules">
      {welcome && <div className="bubble bot" style={{ marginBottom: 18 }}>Hello{first ? ` ${first}` : ''}, and thank you for visiting Fitler Club. I'm your planning concierge. Work through the four modules below, at your own pace, and I'll put together a personalized planning guide that your coordinator will review and share with you. Your coordinator confirms each selection before anything is final.</div>}
      <div className="tracker" role="list">
        {view.map((m, i) => (
          <button key={m.id} role="listitem" className={`tstep ${m.status} ${i === active ? 'on' : ''}`} onClick={() => go(i)}>
            <span className="tnum">{m.status === 'confirmed' ? '✓' : i + 1}</span>
            <span className="ttext"><span className="ttitle">{m.title}</span><span className="tstatus">{STATUS[m.status]}</span></span>
          </button>
        ))}
      </div>
      <div className="tracker-sum">{confirmedCount} of 4 confirmed by your coordinator{pendingCount ? ` · ${pendingCount} awaiting confirmation` : ''}</div>

      <div className="module-card">
        <div className="spread">
          <div>
            <div className="eyebrow">Module {active + 1} of 4</div>
            <h2 style={{ margin: '6px 0 2px' }}>{def.title}</h2>
            <div className="muted small">{def.blurb}</div>
          </div>
          <span className={`mstatus ${cur.status}`}>{STATUS[cur.status]}</span>
        </div>

        {editing ? (
          <div className="mform">
            {def.fields.filter((f) => !f.showIf || f.showIf(form)).map((f) => <Field key={f.key} f={f} v={form[f.key]} set={(v) => set(f.key, v)} guests={Number(form.guests) || Number(view[0]?.confirmed?.guests) || 0} />)}
            <div className="spread" style={{ marginTop: 18 }}>
              {cur.status !== 'not_started' ? <button className="btn ghost sm" onClick={() => { setEditing(false); setForm(initial); setMsg(null); }} disabled={busy}>Cancel</button> : <span />}
              <button className="btn" onClick={send} disabled={busy}>{busy ? <><span className="spinner" /> {lastToSend ? 'Writing your guide…' : 'Sending…'}</> : 'Send to my coordinator'}</button>
            </div>
            {busy && lastToSend && <div className="okbox" role="status" style={{ marginTop: 14 }}>Writing your planning guide. This takes about 20 seconds.</div>}
          </div>
        ) : (
          <div className="msummary">
            {cur.confirmed && (
              <>
                <div className="mhead">Confirmed by your coordinator</div>
                <dl className="kv">{def.fields.filter((f) => !f.showIf || f.showIf(cur.confirmed)).map((f) => <React.Fragment key={f.key}><dt>{f.label}</dt><dd>{f.type === 'courses' ? courseText(cur.confirmed.courses) : show(f, cur.confirmed[f.key])}</dd></React.Fragment>)}</dl>
              </>
            )}
            {cur.pending_rows?.length > 0 && (
              <>
                <div className="mhead pending">Awaiting your coordinator</div>
                <ul className="change-list">{cur.pending_rows.map((r, i) => <li key={i}><b>{r.field}</b><span>{r.before && r.before !== '—' ? <><s className="muted">{r.before}</s> → {r.after}</> : r.after}</span></li>)}</ul>
              </>
            )}
            {!cur.confirmed && !cur.pending_rows?.length && <p className="muted">Not started yet.</p>}
            <div className="spread" style={{ marginTop: 16 }}>
              <span className="small muted">{cur.status === 'pending' ? 'Your coordinator confirms each selection before anything is final.' : ''}</span>
              <button className="btn ghost sm" onClick={() => { setForm(initial); setEditing(true); setMsg(null); }}>{cur.status === 'not_started' ? 'Start' : 'Change this'}</button>
            </div>
          </div>
        )}
        {msg && <div className={msg.ok ? 'okbox' : 'flagbox'} style={{ marginTop: 14 }}>{msg.text}</div>}
        <div className="spread" style={{ marginTop: 18 }}>
          <button className="linkish" disabled={active === 0} onClick={() => go(active - 1)} style={{ visibility: active === 0 ? 'hidden' : 'visible' }}>← {MODULES[active - 1]?.title}</button>
          <button className="linkish" onClick={() => go(active + 1)} style={{ visibility: active === 3 ? 'hidden' : 'visible' }}>{MODULES[active + 1]?.title} →</button>
        </div>
      </div>
    </section>
  );
}

const courseText = (c = {}) => sortCourses(Object.keys(c || {})).map((k) => `${k}: ${c[k]}`).join(' · ') || 'Not chosen yet';

function Field({ f, v, set, guests }) {
  const toggle = (o) => { const a = [].concat(v || []); set(a.includes(o) ? a.filter((x) => x !== o) : [...a, o]); };
  return (
    <div className="mfield">
      <label className="mlabel">{f.label}{f.optional && <span className="muted"> (optional)</span>}</label>
      {(f.type === 'text' || f.type === 'number') && <input className="input" type={f.type === 'number' ? 'number' : 'text'} min={f.type === 'number' ? 1 : undefined} value={v ?? ''} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />}
      {f.type === 'longtext' && <textarea className="input" rows={3} value={v ?? ''} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />}
      {f.type === 'chips' && <div className="row" style={{ gap: 8 }}>{f.options.map((o) => <button type="button" key={o} className={`chip ${v === o ? 'on' : ''}`} onClick={() => set(v === o ? '' : o)}>{o}</button>)}</div>}
      {f.type === 'multi' && <div className="row" style={{ gap: 8 }}>{f.options.map((o) => <button type="button" key={o} className={`chip ${[].concat(v || []).includes(o) ? 'on' : ''}`} onClick={() => toggle(o)}>{o}</button>)}</div>}
      {f.type === 'room' && (
        <select className="input" value={v || ''} onChange={(e) => set(e.target.value)}>
          <option value="">Choose a room</option>
          {KB.spaces.map((s) => <option key={s.id} value={s.id} disabled={guests > 0 && s.caps.max < guests}>{s.name} · {s.level} · {s.capacity.join(', ')}{guests > 0 && s.caps.max < guests ? ' (too small)' : ''}</option>)}
        </select>
      )}
      {f.type === 'courses' && (
        <div className="grid2" style={{ gap: 10 }}>
          {KB.courseOrder.map((c) => (
            <label key={c} className="field"><span>{c}</span>
              <select className="input" value={(v || {})[c] || ''} onChange={(e) => set({ ...(v || {}), [c]: e.target.value })}>
                <option value="">Choose…</option>
                {(KB.courses[c] || []).map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      {f.type === 'extras' && (
        <div className="grid2" style={{ gap: 8 }}>
          {KB.addons.map((a) => (
            <label key={a.id} className={`opt ${[].concat(v || []).includes(a.name) ? 'on' : ''}`}>
              <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><input type="checkbox" checked={[].concat(v || []).includes(a.name)} onChange={() => toggle(a.name)} /><span><b style={{ fontWeight: 600 }}>{a.name}</b><br /><span className="small muted">{a.category}{a.note ? ` · ${a.note}` : ''}</span></span></span>
              <span className="price">{priceText(a.price, a.unit)}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
