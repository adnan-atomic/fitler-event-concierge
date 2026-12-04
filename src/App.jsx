import React, { useEffect, useState } from 'react';
import { api, navigate } from './api.js';
import Dashboard from './pages/Dashboard.jsx';
import EventWorkspace from './pages/EventWorkspace.jsx';
import ClientPortal from './pages/ClientPortal.jsx';
import { Mark } from './components/Mark.jsx';

export function Brand({ title }) {
  return (
    <span className="brand">
      <Mark />
      {title && <><span className="brand-div" /><span className="brand-title">{title}</span></>}
    </span>
  );
}

function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return path;
}

export function Toast({ msg }) {
  return msg ? <div className="toast">{msg}</div> : null;
}

function TopBar({ config, onReset }) {
  const [arm, setArm] = useState(false);
  const click = () => {
    if (!arm) { setArm(true); setTimeout(() => setArm(false), 8000); return; }
    setArm(false); onReset();
  };
  return (
    <header className="topbar">
      <a className="brand-link" style={{ textDecoration: "none" }} href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
        <Brand title="Event Concierge" />
      </a>
      <div className="row" style={{ gap: 10 }}>
        {config && (
          <span className="pill" title={config.model || 'Template engine (no model key configured)'}>
            <span className={`dot ${config.ai === 'claude' ? 'good' : 'warn'}`} />
            {config.ai === 'claude' ? 'AI: Claude' : 'AI: template mode'}
          </span>
        )}
        {config && (
          <span className="pill" title={config.email ? 'Clients can email their guide as a PDF (Mailgun)' : 'Add MAILGUN_API_KEY and MAILGUN_DOMAIN to turn on guide emails'}>
            <span className={`dot ${config.email ? 'good' : 'neutral'}`} />{config.email ? 'Email: on' : 'Email: off'}
          </span>
        )}
        {config && <span className="pill" title="Where data is stored">{config.store === 'supabase' ? 'Supabase' : 'In-memory'}</span>}
        <button className={`link ${arm ? 'armed' : ''}`} onClick={click}>{arm ? 'Click again to reset' : 'Reset demo'}</button>
      </div>
    </header>
  );
}

export default function App() {
  const path = usePath();
  const [config, setConfig] = useState(null);
  const [toast, setToast] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const isClient = path.startsWith('/c/');

  useEffect(() => {
    api('/config').then(setConfig).catch(() => {});
  }, []);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2600); };

  if (isClient) return <ClientPortal token={path.split('/')[2]} view={path.split('/')[3]} />;

  const reset = async () => {
    await api('/reset', { method: 'POST' });
    flash('Demo data reset');
    navigate('/');
    setReloadKey((k) => k + 1);
  };

  const eventMatch = path.match(/^\/events\/([^/]+)/);
  return (
    <>
      <TopBar config={config} onReset={reset} />
      {eventMatch
        ? <EventWorkspace key={eventMatch[1] + reloadKey} id={eventMatch[1]} flash={flash} />
        : <Dashboard key={reloadKey} flash={flash} />}
      <div className="footer-note">Fitler Club · Event Concierge prototype · Rooms, menus and prices from Fitler Club's event files · Not connected to Tripleseat or HubSpot</div>
      <Toast msg={toast} />
    </>
  );
}
