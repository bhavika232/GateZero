import { useNavigate } from 'react-router-dom';

import AppShell from '../components/AppShell.jsx';
import SpotlightCard from '../components/bits/SpotlightCard.jsx';
import { exampleBody, fieldsOf } from '../lib/schema.js';
import { useGateway } from '../state/GatewayContext.jsx';

const TONES = ['blue', 'pink', 'green'];

export default function Tools() {
  const { tools, setDraft } = useGateway();
  const navigate = useNavigate();

  const tryTool = (tool) => {
    setDraft(exampleBody(tool));
    navigate('/app/console');
  };

  return (
    <AppShell title="Tools">
      <p className="page-note">
        These are the tools granted to this agent. Anything not listed here is refused, and the
        gateway never reveals what other agents can use.
      </p>

      {tools.length === 0 ? (
        <div className="panel">
          <p className="empty">
            This agent has no tools yet. Grant one on the server with{' '}
            <code>uv run python -m app.cli grant demo-agent echo</code>, then reconnect.
          </p>
        </div>
      ) : (
        <div className="tool-grid">
          {tools.map((tool, index) => {
            const fields = fieldsOf(tool.arguments_schema);
            const strict = tool.arguments_schema?.additionalProperties === false;
            return (
              <SpotlightCard key={tool.name} tone={TONES[index % TONES.length]} className="tool">
                <div className="tool__head">
                  <h2>{tool.name}</h2>
                  <span className="tag tag--green">Granted</span>
                </div>
                <p className="tool__about">{tool.description}</p>

                <table className="args">
                  <caption>Arguments</caption>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Type</th>
                      <th scope="col">Limits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((field) => (
                      <tr key={field.name}>
                        <th scope="row">
                          <code>{field.name}</code>
                          {field.required && <span className="args__required">required</span>}
                        </th>
                        <td>{field.type}</td>
                        <td>{field.limits || 'none'}</td>
                      </tr>
                    ))}
                    {fields.length === 0 && (
                      <tr>
                        <td colSpan={3}>Takes no arguments.</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="tool__foot">
                  <p>{strict ? 'Unknown fields are refused.' : 'Accepts extra fields.'}</p>
                  <button
                    type="button"
                    className="button button--quiet button--small"
                    onClick={() => tryTool(tool)}
                  >
                    Try in console
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
