// The frame around every dashboard: navigation on the left, live status at the top.

import { NavLink, useNavigate } from 'react-router-dom';

import { useGateway, useHealthPolling } from '../state/GatewayContext.jsx';
import { databaseStatus, gatewayStatus, StatusChip } from './ui.jsx';
import Wordmark from './Wordmark.jsx';

const ICONS = {
  overview: 'M3 12h4l2-6 4 12 2-6h6',
  console: 'M4 6l6 6-6 6M12 18h8',
  tools: 'M4 7h16M4 12h16M4 17h10',
  activity: 'M12 7v5l3 3M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
};

const LINKS = [
  { to: '/app', label: 'Overview', icon: 'overview', end: true },
  { to: '/app/console', label: 'Console', icon: 'console' },
  { to: '/app/tools', label: 'Tools', icon: 'tools' },
  { to: '/app/activity', label: 'Activity', icon: 'activity' },
];

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function AppShell({ title, children }) {
  const { mode, health, disconnect } = useGateway();
  const navigate = useNavigate();
  useHealthPolling();

  const leave = () => {
    disconnect();
    navigate('/connect');
  };

  return (
    <div className="shell">
      <aside className="rail">
        <Wordmark />
        <nav className="rail__nav" aria-label="Dashboards">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `rail__link ${isActive ? 'is-active' : ''}`}
            >
              <Icon name={link.icon} />
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="rail__foot">
          {mode === 'sim' && (
            <p className="sim-flag">
              Simulated gateway. Nothing here is authenticated, executed or audited.
            </p>
          )}
          <button type="button" className="button button--ghost button--small" onClick={leave}>
            Disconnect
          </button>
        </div>
      </aside>

      <main className="stage">
        <header className="stage__head">
          <h1>{title}</h1>
          <div className="stage__status">
            <StatusChip label="Gateway" {...gatewayStatus(health)} />
            <StatusChip label="Database" {...databaseStatus(health)} />
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
