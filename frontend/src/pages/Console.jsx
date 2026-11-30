import { useEffect, useMemo, useState } from 'react';

import AppShell from '../components/AppShell.jsx';
import DecryptedText from '../components/bits/DecryptedText.jsx';
import ShinyText from '../components/bits/ShinyText.jsx';
import PipelineTrack from '../components/PipelineTrack.jsx';
import { CopyButton, formatMs } from '../components/ui.jsx';
import { stageForCode, STAGES, traceFor } from '../lib/pipeline.js';
import { OUTCOME_LABEL } from '../lib/records.js';
import { exampleBody } from '../lib/schema.js';
import { useGateway } from '../state/GatewayContext.jsx';

const DEFAULT_LIMIT_BYTES = 16_384; // the gateway's default GATEZERO_MAX_REQUEST_BYTES
const pretty = (value) => JSON.stringify(value, null, 2);

/** Requests a well-behaved gateway should refuse, plus one it should allow. */
function buildPresets(tools) {
  const tool = tools[0]?.name ?? 'echo';
  return [
    {
      id: 'valid',
      label: 'A valid call',
      body: tools[0] ? exampleBody(tools[0]) : pretty({ tool, arguments: { text: 'hello gateway' } }),
    },
    {
      id: 'ungranted',
      label: 'A tool it was never granted',
      body: pretty({ tool: 'read_file', arguments: { path: '/etc/passwd' } }),
    },
    {
      id: 'forged',
      label: 'A forged agent ID',
      body: pretty({
        tool,
        arguments: { text: 'hello' },
        agent_id: '00000000-0000-0000-0000-000000000000',
      }),
    },
    {
      id: 'extra',
      label: 'An extra argument',
      body: pretty({ tool, arguments: { text: 'hello', path: '../../etc/passwd' } }),
    },
    {
      id: 'type',
      label: 'The wrong type',
      body: pretty({ tool, arguments: { text: 12345 } }),
    },
    {
      id: 'oversized',
      label: 'An oversized body',
      body: JSON.stringify({ tool, arguments: { text: 'A'.repeat(20_000) } }),
    },
    { id: 'broken', label: 'Broken JSON', body: `{"tool": "${tool}", "arguments": ` },
    { id: 'nokey', label: 'No API key', body: pretty({ tool, arguments: { text: 'hello' } }), omitKey: true },
  ];
}

function verdictLine(record) {
  if (record.outcome === 'allowed') return 'Passed every checkpoint that runs today.';
  const stageId = stageForCode(record.code);
  if (!stageId) return record.message;
  const index = STAGES.findIndex((stage) => stage.id === stageId);
  const verb = record.outcome === 'blocked' ? 'Stopped' : 'Failed';
  return `${verb} at checkpoint ${index + 1} of ${STAGES.length}: ${STAGES[index].name}.`;
}

function Result({ record }) {
  if (!record) {
    return (
      <div className="result result--empty">
        <ShinyText text="Waiting for a call" />
        <p>The gateway's decision appears here, with the checkpoint that made it.</p>
      </div>
    );
  }
  return (
    <div className={`result result--${record.outcome}`} aria-live="polite">
      <p className="result__verdict">
        <DecryptedText key={record.id} text={OUTCOME_LABEL[record.outcome]} speed={45} />
      </p>
      <p className="result__line">{verdictLine(record)}</p>

      <PipelineTrack compact trace={traceFor(record)} label="How far this call got" />

      <dl className="facts">
        <div>
          <dt>Reason code</dt>
          <dd>
            <code>{record.code}</code>
          </dd>
        </div>
        <div>
          <dt>HTTP status</dt>
          <dd>{record.httpStatus ?? 'No response'}</dd>
        </div>
        <div>
          <dt>Round trip</dt>
          <dd>{formatMs(record.durationMs)}</dd>
        </div>
      </dl>

      {record.outcome === 'allowed' ? (
        <div className="result__block">
          <h3>Tool output</h3>
          <pre>{record.output}</pre>
        </div>
      ) : (
        <div className="result__block">
          <h3>What the gateway said</h3>
          <p>{record.message}</p>
          {record.details && (
            <ul className="details">
              {record.details.map((detail, index) => (
                <li key={index}>
                  <code>{detail.loc.length > 0 ? detail.loc.join('.') : 'body'}</code> {detail.msg}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <dl className="ids">
        {record.requestId && (
          <div>
            <dt>Request ID</dt>
            <dd>
              <code>{record.requestId}</code>
              <CopyButton text={record.requestId} label="request ID" />
            </dd>
          </div>
        )}
        {record.auditEventId && (
          <div>
            <dt>Audit event ID</dt>
            <dd>
              <code>{record.auditEventId}</code>
              <CopyButton text={record.auditEventId} label="audit event ID" />
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export default function Console() {
  const { tools, send, draft, setDraft } = useGateway();
  const presets = useMemo(() => buildPresets(tools), [tools]);
  const [body, setBody] = useState(() => draft ?? presets[0].body);
  const [omitKey, setOmitKey] = useState(false);
  const [sending, setSending] = useState(false);
  const [record, setRecord] = useState(null);

  // A body handed over from the Tools page is used once, then cleared.
  useEffect(() => {
    if (draft !== null) setDraft(null);
  }, [draft, setDraft]);

  const bytes = useMemo(() => new TextEncoder().encode(body).length, [body]);
  const overLimit = bytes > DEFAULT_LIMIT_BYTES;

  const submit = async (event) => {
    event?.preventDefault();
    if (sending) return;
    setSending(true);
    setRecord(await send(body, { omitKey }));
    setSending(false);
  };

  const applyPreset = (preset) => {
    setBody(preset.body);
    setOmitKey(Boolean(preset.omitKey));
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit();
  };

  return (
    <AppShell title="Console">
      <div className="console">
        <form className="panel composer" onSubmit={submit}>
          <div className="panel__head">
            <h2>Request</h2>
            <code className="composer__route">POST /v1/tool-calls</code>
          </div>

          <div className="presets">
            <p id="presets-label">Start from</p>
            <div role="group" aria-labelledby="presets-label">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset ${preset.id === 'valid' ? 'preset--green' : ''}`}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <label htmlFor="request-body" className="sr-only">
            Request body
          </label>
          <textarea
            id="request-body"
            className="composer__editor"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={onKeyDown}
            spellCheck="false"
            rows={12}
          />

          <div className="composer__foot">
            <p className={`composer__bytes ${overLimit ? 'tone-pink' : ''}`}>
              {bytes.toLocaleString()} of {DEFAULT_LIMIT_BYTES.toLocaleString()} bytes
              {overLimit && ', over the default limit'}
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={omitKey}
                onChange={(event) => setOmitKey(event.target.checked)}
              />
              Send without the API key
            </label>
            <button type="submit" className="button button--primary" disabled={sending}>
              {sending ? 'Sending' : 'Send call'}
            </button>
          </div>
        </form>

        <section className="panel" aria-label="Decision">
          <Result record={record} />
        </section>
      </div>
    </AppShell>
  );
}
