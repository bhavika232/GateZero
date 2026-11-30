import { useState } from 'react';
import { Link } from 'react-router-dom';

import DecryptedText from '../components/bits/DecryptedText.jsx';
import PipelineTrack from '../components/PipelineTrack.jsx';
import Wordmark from '../components/Wordmark.jsx';
import ZeroGate from '../components/ZeroGate.jsx';
import { BUILT_COUNT, PLANNED_COUNT, STAGES } from '../lib/pipeline.js';
import { useGateway } from '../state/GatewayContext.jsx';

export default function Home() {
  const { connected } = useGateway();
  const [selectedId, setSelectedId] = useState(STAGES[0].id);
  const selected = STAGES.find((stage) => stage.id === selectedId);
  const consolePath = connected ? '/app' : '/connect';

  return (
    <div className="home">
      <section className="hero">
        <ZeroGate className="hero__scene" />

        <header className="hero__nav">
          <Wordmark />
          <nav aria-label="Site">
            <a href="#lifecycle" className="hero__link">
              How a call is checked
            </a>
            <Link to={consolePath} className="button button--quiet">
              Open the console
            </Link>
          </nav>
        </header>

        <div className="hero__copy">
          <h1 className="hero__title">
            <DecryptedText text="Every tool call stops at zero." speed={34} delay={250} />
          </h1>
          <p className="hero__lede">
            GateZero stands between an AI agent and the tools it wants to run. Each call is
            identified, checked against an allowlist, validated and written to an audit log.
            Only then does anything execute.
          </p>
          <div className="hero__actions">
            <Link to={consolePath} className="button button--primary">
              Open the console
            </Link>
            <a href="#lifecycle" className="button button--ghost">
              See how a call is checked
            </a>
          </div>
        </div>

        <ul className="hero__legend" aria-label="What the colours mean">
          <li className="legend legend--blue">In flight</li>
          <li className="legend legend--green">Allowed</li>
          <li className="legend legend--pink">Blocked</li>
        </ul>
      </section>

      <section className="lifecycle" id="lifecycle">
        <div className="lifecycle__intro">
          <h2>How a call is checked</h2>
          <p>
            {STAGES.length} checkpoints, always in this order. {BUILT_COUNT} run today.{' '}
            {PLANNED_COUNT} are planned and shown with a dashed line. Select one to see what it
            does.
          </p>
        </div>

        <PipelineTrack
          label="Checkpoints a tool call passes through"
          selectedId={selectedId}
          onSelect={setSelectedId}
        />

        <div className="stage-detail" aria-live="polite">
          <div className="stage-detail__head">
            <h3>{selected.name}</h3>
            <span className={`tag ${selected.built ? 'tag--green' : 'tag--dashed'}`}>
              {selected.built ? 'Runs today' : 'Planned'}
            </span>
          </div>
          <p>{selected.blurb}</p>
          {selected.codes.length > 0 && (
            <p className="stage-detail__codes">
              Refuses with{' '}
              {selected.codes.map((code) => (
                <code key={code}>{code}</code>
              ))}
            </p>
          )}
        </div>
      </section>

      <section className="closing">
        <h2>Try to get something past it</h2>
        <p>
          The console sends real calls through your gateway and shows the checkpoint that
          stopped each one. No backend running? It can also run against a simulated gateway.
        </p>
        <Link to={consolePath} className="button button--primary">
          Open the console
        </Link>
      </section>

      <footer className="home__foot">
        <p>
          GateZero is an MVP in development. It is a general tool-call gateway, not a full MCP
          proxy.
        </p>
      </footer>
    </div>
  );
}
