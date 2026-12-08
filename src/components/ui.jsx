import React, { useState } from 'react';
import { KB, money, priceText, spaceById, sortCourses } from '../../shared/kb.js';
import { STAGES, stageIndex } from '../api.js';
import { withPreview } from '../../shared/photo-previews.js';

// Marks features outside Release 1 (Dhawal, Dec 5): triage and AI reply drafts, room-suggestion orbs, BEO draft, check-against-BEO.
export function LaterTag({ dark }) {
  return <span className={`later-tag ${dark ? 'dark' : ''}`} title="Outside Release 1">Later release</span>;
}

export function Actor({ actor }) {
  const label = { ai: 'AI', coordinator: 'CO', client: 'CL', system: 'SY' }[actor] || '?';
  return <span className={`actor a-${actor}`} title={actor}>{label}</span>;
}

export function FitPill({ fit }) {
  const tone = /strong/i.test(fit) ? 'good' : /review/i.test(fit) ? 'bad' : 'warn';
  return <span className={`pill ${tone}`}>{fit}</span>;
}

export function Stepper({ status }) {
  const idx = stageIndex(status);
  return (
    <div className="stepper">
      {STAGES.map((s, i) => <div key={s.id} className={`step ${i < idx ? 'done' : ''} ${i === idx ? 'now' : ''}`}>{s.label}</div>)}
    </div>
  );
}

export function Flags({ flags, compact }) {
  if (!flags) return null;
  if (!flags.length) return <div className="okbox">✓ Guardrail check passed: no availability, firm-price, discount, vendor or policy commitments.</div>;
  return (
    <div className="flagbox">
      <b>{flags.length} guardrail flag{flags.length > 1 ? 's' : ''}.</b> {compact ? '' : 'Fix before this reaches the client.'}
      <ul>{flags.map((f, i) => <li key={i}><b>{f.label}:</b> “{f.match}” <span className="muted">· {f.why}</span></li>)}</ul>
    </div>
  );
}

// The BEO lists every meal service (breakfast, lunch, reception, dinner), not just dinner.
export function BeoView({ beo, changed = [], later }) {
  if (!beo) return null;
  const hit = (k) => changed.some((c) => c.toLowerCase().includes(k));
  const items = beo.menu?.items || (beo.menu?.style ? [{ meal: 'Menu', selection: beo.menu.style }] : []);
  const courses = beo.menu?.courses ? sortCourses(Object.keys(beo.menu.courses)) : [];
  return (
    <div className="beo">
      <div className="beo-h">
        <div><div className="row" style={{ gap: 8 }}><div className="small" style={{ textTransform: 'uppercase' }}>BEO draft · reference for Tripleseat</div>{later && <LaterTag dark />}</div><b>{beo.event_name}</b></div>
        <span className="pill" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.5)' }}>Revision {beo.revision || 1}</span>
      </div>
      <div className="beo-grid">
        <div><label>Date</label>{beo.date}</div>
        <div className={hit('guest') ? 'changed' : ''}><label>Guests</label>{beo.guest_count}</div>
        <div><label>Space</label>{beo.space}{beo.dinner_space ? <div className="small muted">Dinner: {beo.dinner_space}</div> : null}</div>
        <div className={hit('setup') ? 'changed' : ''}><label>Setup</label>{beo.setup}</div>
      </div>
      <div className="beo-sec">
        <h4>Timeline</h4>
        <table className="t"><tbody>
          {(beo.timeline || []).map((t, i) => (
            <tr key={i} className={hit('start time') && changed.some((c) => t.item.toLowerCase().includes(c.split(' ')[0].toLowerCase())) ? 'changed' : ''}>
              <td style={{ width: 80, fontWeight: 700 }}>{t.time}</td><td>{t.item}</td>
            </tr>
          ))}
        </tbody></table>
      </div>
      <div className={`beo-sec ${hit('menu') ? 'changed' : ''}`}>
        <h4>Menu</h4>
        <table className="t"><tbody>
          {items.map((m, i) => (
            <tr key={i}>
              <td style={{ width: 110, fontWeight: 700 }}>{m.meal}{m.time ? <div className="small muted" style={{ fontWeight: 400 }}>{m.time}</div> : null}</td>
              <td>{m.selection}
                {m.meal === 'Dinner' && courses.length > 0 && <div style={{ marginTop: 4 }}>{courses.map((c) => <div key={c} className="small">{c}: <b>{beo.menu.courses[c]}</b></div>)}</div>}
              </td>
              <td className="small muted" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{m.price != null ? priceText(m.price, m.unit) : ''}</td>
            </tr>
          ))}
        </tbody></table>
        {beo.menu?.notes ? <div className="small muted" style={{ marginTop: 6 }}>{beo.menu.notes}</div> : null}
      </div>
      <div className="beo-sec grid2" style={{ gap: 16 }}>
        <div><h4>Bar</h4>{beo.bar}<div className="small muted">{KB.barNote}</div></div>
        <div className={hit('dietary') ? 'changed' : ''} style={{ padding: 4 }}>
          <h4>Dietary</h4>
          {(beo.dietary || []).length ? (beo.dietary || []).map((d, i) => <div key={i}>{d.need}: <b>{d.count ?? 'count TBC'}</b></div>) : <span className="muted">None noted</span>}
        </div>
      </div>
      <div className="beo-sec grid2" style={{ gap: 16 }}>
        <div className={hit('av') ? 'changed' : ''} style={{ padding: 4 }}><h4>AV</h4>{(beo.av || []).length ? beo.av.join(' · ') : <span className="muted">None</span>}</div>
        <div><h4>Arrival & parking</h4>{beo.parking}{beo.notes ? <div className="small muted" style={{ marginTop: 6 }}>{beo.notes}</div> : null}</div>
      </div>
      <div className="beo-sec small muted">Reference draft only. The team updates the proposal and BEO in Tripleseat; nothing here writes to Tripleseat or HubSpot.</div>
    </div>
  );
}

// Client planning guide in Fitler Club's brand: the website's photo hero with a translucent navy panel,
// Des Montilles title, deck-style specification boxes and website-style photo cards.
export function GuideView({ guide, contactName, interactive, onSendSelections, draft }) {
  const [checked, setChecked] = useState({});
  const [picked, setPicked] = useState({});
  const options = (guide?.options || []).filter((o) => o.price !== undefined); // only Fitler-sourced extras
  if (!guide) return null;
  const space = spaceById(guide.space?.id) || KB.spaces.find((s) => (guide.sections || []).some((x) => x.id === 'spaces' && (x.items || []).some((i) => i.startsWith(s.name))));
  const photos = space?.photos || ['/spaces/entrance.jpg'];
  const sections = (guide.sections || []).filter((s) => s.id !== 'vendors' && (s.body || s.items?.length)); // vendors stay hidden

  const glance = guide.sections?.find((x) => x.id === 'glance')?.items || [];
  const fact = (k) => (glance.find((x) => x.startsWith(`${k}:`)) || '').replace(`${k}:`, '').trim();
  const heroSub = [space?.name, fact('Date'), fact('Guests') && `${fact('Guests')} guests`].filter(Boolean).join('  •  ');
  // Second room (for example the dinner room) named in the setup, for the photo cards.
  const other = KB.spaces.find((x) => x.id !== space?.id && (guide.space?.setup || '').includes(x.name));
  const cards = [
    space && photos[1] && { img: photos[1], title: space.name, sub: `${space.level} · ${space.capacity.join(' · ')}`, link: 'Your space' },
    other && { img: other.photos[0], title: other.name, sub: `${other.level} · ${other.capacity.join(' · ')}`, link: 'Also in your plan' },
  ].filter(Boolean);

  if (typeof document !== 'undefined' && photos[0] && !document.querySelector(`link[data-hero="${photos[0]}"]`)) {
    const l = document.createElement('link'); l.rel = 'preload'; l.as = 'image'; l.href = photos[0]; l.setAttribute('fetchpriority', 'high'); l.dataset.hero = photos[0]; document.head.appendChild(l);
  }

  return (
    <div className="guide">
      <div className="guide-hero" style={{ backgroundImage: withPreview(photos[0]) }} role="img" aria-label={space?.name || 'Fitler Club'}>
        <div className="hero-panel">
          {draft && <div className="draft-flag">Draft plan · not shared with the client</div>}
          <div className="eyebrow">{draft ? 'Coordinator draft' : 'Your planning guide'}{contactName ? ` · ${draft ? 'for' : 'prepared for'} ${contactName}` : ''}</div>
          <h1>{guide.title}</h1>
          {heroSub && <div className="hero-sub">{heroSub}</div>}
          {space?.tagline && <div className="tagline">{space.tagline}</div>}
        </div>
      </div>
      <div className="guide-body">
        {space && (
          <div className="guide-specs">
            <div className="facts">
              <div className="spec-label">The space</div>
              <div className="spec-value">{space.name}</div>
              <div className="spec-value">{space.sqft.toLocaleString('en-US')} sq. ft.{space.dims ? ` · ${space.dims}` : ''}</div>
              <div className="spec-label">Capacity</div>
              <div className="spec-value">{space.capacity.join(' · ')}</div>
            </div>
            <div className="spec">
              <div className="spec-label">Your event</div>
              {glance.slice(0, 2).map((x) => <div key={x} className="spec-value">{x}</div>)}
              {guide.space?.setup && <><div className="spec-label">Setup</div><div className="spec-value">{guide.space.setup}</div></>}
            </div>
          </div>
        )}
        <p className="guide-intro">{guide.intro}</p>
        {guide.update_note && <p className="small muted" style={{ textAlign: 'center' }}>{guide.update_note} · {new Date(guide.updated_at).toLocaleDateString()}</p>}
        {guide.approved_at && <p className="eyebrow" style={{ display: 'flex', justifyContent: 'center', margin: '4px 0 24px' }}>✓ Reviewed by your coordinator · {new Date(guide.approved_at).toLocaleDateString()}</p>}

        {cards.length > 0 && (
          <div className="photo-cards">
            {cards.map((c) => (
              <div className="photo-card" key={c.title} style={{ backgroundImage: withPreview(c.img) }}>
                <div className="pc-text"><div className="pc-title">{c.title}</div><div className="pc-sub">{c.sub}</div><div className="pc-link">{c.link} ›</div></div>
              </div>
            ))}
          </div>
        )}

        <div className="grid2">
          {sections.map((s) => (
            <div className="gsec" key={s.id}>
              <h3>{s.heading}</h3>
              {s.body && <div className="muted">{s.body}</div>}
              {s.items?.length > 0 && <ul>{s.items.map((it, i) => <li key={i}>{it}</li>)}</ul>}
            </div>
          ))}
        </div>

        <div className="grid2">
          <div className="gsec">
            <h3>Decisions we need from you</h3>
            {(guide.decisions || []).map((d) => (
              <label className="check" key={d.id}>
                <input type="checkbox" checked={!!checked[d.id]} onChange={(e) => setChecked({ ...checked, [d.id]: e.target.checked })} disabled={!interactive} />
                <span style={{ textDecoration: checked[d.id] ? 'line-through' : 'none', color: checked[d.id] ? 'var(--slate)' : 'inherit' }}>{d.text}</span>
              </label>
            ))}
          </div>
          <div className="gsec">
            <h3>Next steps</h3>
            {(guide.next_steps || []).map((n, i) => (
              <div className="check" key={i}>
                <span className={`owner ${n.owner === 'You' ? 'you' : 'fc'}`}>{n.owner}</span><span>{n.text}</span>
              </div>
            ))}
          </div>
        </div>

        {options.length > 0 && (
          <div className="gsec">
            <div className="spread">
              <div><h3>Extras to consider</h3><div className="muted small">From Fitler Club's published menus, at their listed prices. Tax and service charge are additional; your coordinator includes anything you pick in your proposal.</div></div>
            </div>
            <div className="grid2" style={{ gap: 8, marginTop: 12 }}>
              {options.map((o) => (
                <label key={o.id} className={`opt ${picked[o.id] ? 'on' : ''}`}>
                  <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                    <input type="checkbox" checked={!!picked[o.id]} disabled={!interactive} onChange={(e) => setPicked({ ...picked, [o.id]: e.target.checked })} />
                    <span><b style={{ fontWeight: 600 }}>{o.name}</b><br /><span className="small muted">{o.category}{o.note ? ` · ${o.note}` : ''}</span></span>
                  </span>
                  <span className="price">{o.price != null ? money(o.price) : 'In your proposal'}{o.unit ? <span className="unit">{o.unit}</span> : null}</span>
                </label>
              ))}
            </div>
            {interactive && (
              <div className="spread" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                <button className="btn sm no-print" disabled={!Object.values(picked).some(Boolean)}
                  onClick={() => onSendSelections?.(options.filter((o) => picked[o.id]).map((o) => o.name))}>
                  Send my picks to my coordinator
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
