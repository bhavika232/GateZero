import { Link } from 'react-router-dom';

import AppShell from '../components/AppShell.jsx';
import CountUp from '../components/bits/CountUp.jsx';
import ShinyText from '../components/bits/ShinyText.jsx';
import SpotlightCard from '../components/bits/SpotlightCard.jsx';
import {
  databaseStatus,
  formatTime,
  gatewayStatus,
  OutcomeBadge,
  Sparkline,
} from '../components/ui.jsx';
import { stageForCode, STAGES } from '../lib/pipeline.js';
import { useGateway } from '../state/GatewayContext.jsx';

function count(log, outcome) {
  return log.filter((record) => record.outcome === outcome).length;
}

/** How many blocked calls each checkpoint stopped, busiest first. */
function blocksByStage(log) {
  const totals = new Map();
  for (const record of log) {
    if (record.outcome !== 'blocked') continue;
    const stageId = stageForCode(record.code);
    if (stageId) totals.set(stageId, (totals.get(stageId) ?? 0) + 1);
  }
  return STAGES.filter((stage) => totals.has(stage.id))
    .map((stage) => ({ name: stage.name, total: totals.get(stage.id) }))
    .sort((a, b) => b.total - a.total);
}

export default function Overview() {
  const { health, tools, log, mode } = useGateway();
  const gateway = gatewayStatus(health);
  const database = databaseStatus(health);
  const lastPing = health.pings.at(-1);
  const blocks = blocksByStage(log);
  const busiest = blocks[0]?.total ?? 1;
  const strip = log.slice(0, 48).reverse(); // oldest on the left
  const slowest = Math.max(...strip.map((record) => record.durationMs ?? 0), 1);

  return (
    <AppShell title="Overview">
      <div className="tiles">
        <SpotlightCard tone={gateway.tone === 'pink' ? 'pink' : 'blue'} className="tile">
          <h2>Gateway</h2>
          <p className={`tile__value tone-${gateway.tone}`}>{gateway.value}</p>
          <Sparkline values={health.pings} label="Response time of recent health checks" />
          <p className="tile__note">
            {lastPing === undefined ? 'Waiting for the first check' : `Last check took ${lastPing} ms`}
          </p>
        </SpotlightCard>

        <SpotlightCard tone={database.tone === 'pink' ? 'pink' : 'green'} className="tile">
          <h2>Audit database</h2>
          <p className={`tile__value tone-${database.tone}`}>{database.value}</p>
          <p className="tile__note">
            Every decision is written to PostgreSQL. If it can't be written, allowed calls don't
            run.
          </p>
        </SpotlightCard>

        <SpotlightCard tone="pink" className="tile">
          <h2>This agent</h2>
          <p className="tile__value">
            {tools.length} {tools.length === 1 ? 'tool' : 'tools'} granted
          </p>
          <p className="tile__note">
            {mode === 'sim' ? 'Simulated identity.' : 'Identity comes from the API key.'}{' '}
            <Link to="/app/tools">See the tools</Link>
          </p>
        </SpotlightCard>
      </div>

      <section className="panel" aria-labelledby="session-title">
        <div className="panel__head">
          <h2 id="session-title">Calls from this tab</h2>
          <Link to="/app/console" className="button button--quiet button--small">
            Send a call
          </Link>
        </div>

        <dl className="totals">
          <div className="totals__item tone-green">
            <dt>Allowed</dt>
            <dd>
              <CountUp value={count(log, 'allowed')} />
            </dd>
          </div>
          <div className="totals__item tone-pink">
            <dt>Blocked</dt>
            <dd>
              <CountUp value={count(log, 'blocked')} />
            </dd>
          </div>
          <div className="totals__item tone-grey">
            <dt>Failed</dt>
            <dd>
              <CountUp value={count(log, 'failed')} />
            </dd>
          </div>
        </dl>

        {log.length === 0 ? (
          <p className="empty">
            <ShinyText text="No calls yet. Send one from the console to see it land here." />
          </p>
        ) : (
          <div
            className="strip"
            role="img"
            aria-label={`The last ${strip.length} calls in order. Bar height shows response time.`}
          >
            {strip.map((record) => (
              <span
                key={record.id}
                className={`strip__bar strip__bar--${record.outcome}`}
                style={{ height: `${18 + ((record.durationMs ?? 0) / slowest) * 82}%` }}
              />
            ))}
          </div>
        )}
      </section>

      {log.length > 0 && (
        <div className="split">
          <section className="panel" aria-labelledby="latest-title">
            <div className="panel__head">
              <h2 id="latest-title">Latest decisions</h2>
              <Link to="/app/activity">All activity</Link>
            </div>
            <ul className="latest">
              {log.slice(0, 5).map((record) => (
                <li key={record.id}>
                  <OutcomeBadge outcome={record.outcome} />
                  <span className="latest__tool">{record.tool ?? 'unreadable request'}</span>
                  <code>{record.code}</code>
                  <time>{formatTime(record.at)}</time>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="stops-title">
            <div className="panel__head">
              <h2 id="stops-title">Where calls were stopped</h2>
            </div>
            {blocks.length === 0 ? (
              <p className="empty">Nothing has been blocked yet.</p>
            ) : (
              <ul className="stops">
                {blocks.map((block) => (
                  <li key={block.name}>
                    <span>{block.name}</span>
                    <span className="stops__meter" aria-hidden="true">
                      <span style={{ width: `${(block.total / busiest) * 100}%` }} />
                    </span>
                    <span className="stops__total">{block.total}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
