import { useState } from 'react';
import { Link } from 'react-router-dom';

import AppShell from '../components/AppShell.jsx';
import { CopyButton, formatMs, formatTime, OutcomeBadge } from '../components/ui.jsx';
import { useGateway } from '../state/GatewayContext.jsx';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'allowed', label: 'Allowed' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'failed', label: 'Failed' },
];

export default function Activity() {
  const { log } = useGateway();
  const [filter, setFilter] = useState('all');
  const rows = filter === 'all' ? log : log.filter((record) => record.outcome === filter);

  return (
    <AppShell title="Activity">
      <p className="page-note">
        Calls sent from this tab, newest first. This list is cleared when you reload. The
        gateway's permanent audit log is in PostgreSQL; reading it from here needs the planned{' '}
        <code>GET /v1/audit-events</code> endpoint. Until then, look up a request ID in the{' '}
        <code>audit_events</code> table.
      </p>

      <div className="filters" role="group" aria-label="Filter by decision">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`preset ${filter === option.id ? 'is-active' : ''}`}
            aria-pressed={filter === option.id}
            onClick={() => setFilter(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="panel panel--flush">
        {rows.length === 0 ? (
          <p className="empty">
            {log.length === 0 ? (
              <>
                No calls yet. <Link to="/app/console">Send one from the console.</Link>
              </>
            ) : (
              'No calls match this filter.'
            )}
          </p>
        ) : (
          <div className="table-scroll">
            <table className="activity">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Tool</th>
                  <th scope="col">Decision</th>
                  <th scope="col">Reason code</th>
                  <th scope="col">HTTP</th>
                  <th scope="col">Round trip</th>
                  <th scope="col">Request ID</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <time>{formatTime(record.at)}</time>
                    </td>
                    <td>{record.tool ?? 'unreadable'}</td>
                    <td>
                      <OutcomeBadge outcome={record.outcome} />
                    </td>
                    <td>
                      <code>{record.code}</code>
                    </td>
                    <td>{record.httpStatus ?? 'none'}</td>
                    <td>{formatMs(record.durationMs)}</td>
                    <td>
                      {record.requestId ? (
                        <span className="activity__id">
                          <code title={record.requestId}>{record.requestId.slice(0, 8)}</code>
                          <CopyButton text={record.requestId} label="request ID" />
                        </span>
                      ) : (
                        'none'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
