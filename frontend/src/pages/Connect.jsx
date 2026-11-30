import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { gatewayStatus, StatusChip } from '../components/ui.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useGateway, useHealthPolling } from '../state/GatewayContext.jsx';

const PROBLEMS = {
  AUTH_MISSING: 'Paste an API key first.',
  AUTH_INVALID:
    'The gateway rejected that key. Check you copied all of it, and that it has not been revoked.',
  AUTH_WRONG_ROLE:
    'That key belongs to an auditor identity. Only keys with the agent role can list or call tools.',
  UNREACHABLE:
    "No gateway answered. Start the backend, then try again: uv run uvicorn app.main:create_app --factory --reload",
};

export default function Connect() {
  const { connect, connectSimulated, health } = useGateway();
  const navigate = useNavigate();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  useHealthPolling();

  const submit = async (event) => {
    event.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) {
      setProblem(PROBLEMS.AUTH_MISSING);
      return;
    }
    setBusy(true);
    setProblem(null);
    const result = await connect(trimmed);
    setBusy(false);
    if (result.ok) navigate('/app');
    else setProblem(PROBLEMS[result.code] ?? `The gateway answered ${result.code}.`);
  };

  const simulate = async () => {
    await connectSimulated();
    navigate('/app');
  };

  return (
    <div className="connect">
      <header className="connect__nav">
        <Wordmark />
      </header>

      <main className="connect__panel">
        <h1>Connect an agent</h1>
        <p className="connect__lede">
          Paste the API key of the agent you want to act as. Everything you see afterwards is
          what that agent is allowed to see.
        </p>

        <form onSubmit={submit} noValidate>
          <label htmlFor="api-key">Agent API key</label>
          <input
            id="api-key"
            type="password"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="gz_…"
            autoComplete="off"
            spellCheck="false"
            aria-describedby="key-help key-problem"
            aria-invalid={problem !== null}
          />
          <p id="key-help" className="hint">
            The key stays in this tab's memory and is forgotten when you reload. Create one with{' '}
            <code>uv run python -m app.cli issue-key demo-agent</code>
          </p>
          <p id="key-problem" className="problem" role="alert">
            {problem}
          </p>
          <button type="submit" className="button button--primary" disabled={busy}>
            {busy ? 'Connecting' : 'Connect'}
          </button>
        </form>

        <div className="connect__status">
          <StatusChip label="Gateway at /api" {...gatewayStatus(health)} />
        </div>

        <div className="connect__alt">
          <p>No backend running?</p>
          <button type="button" className="button button--ghost" onClick={simulate}>
            Use a simulated gateway
          </button>
        </div>
      </main>
    </div>
  );
}
