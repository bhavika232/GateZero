// Small display pieces shared by the dashboards.

import { useState } from 'react';

import { OUTCOME_LABEL } from '../lib/records.js';

const TONE_BY_OUTCOME = { allowed: 'green', blocked: 'pink', failed: 'grey' };

export function OutcomeBadge({ outcome }) {
  return (
    <span className={`badge badge--${TONE_BY_OUTCOME[outcome]}`}>{OUTCOME_LABEL[outcome]}</span>
  );
}

/** A dot plus two words, e.g. "Gateway  Up". `tone`: green | pink | blue | grey */
export function StatusChip({ label, value, tone }) {
  return (
    <span className="chip">
      <span className={`dot dot--${tone} ${tone === 'green' ? 'dot--pulse' : ''}`} aria-hidden="true" />
      <span className="chip__label">{label}</span>
      <span className="chip__value">{value}</span>
    </span>
  );
}

export function gatewayStatus(health) {
  if (health.gateway === 'up') return { value: 'Up', tone: 'green' };
  if (health.gateway === 'down') return { value: 'Unreachable', tone: 'pink' };
  return { value: 'Checking', tone: 'grey' };
}

export function databaseStatus(health) {
  if (health.db === 'ready') return { value: 'Ready', tone: 'green' };
  if (health.db === 'not_ready') return { value: 'Not ready', tone: 'pink' };
  return { value: health.gateway === 'down' ? 'Unknown' : 'Checking', tone: 'grey' };
}

/** A line chart with no axes, for a short series of numbers. */
export function Sparkline({ values, label }) {
  const width = 240;
  const height = 48;
  if (values.length < 2) {
    return <div className="sparkline sparkline--empty" role="img" aria-label={label} />;
  }
  const max = Math.max(...values, 1);
  const stepX = width / (values.length - 1);
  const points = values.map((value, index) => {
    const x = index * stepX;
    const y = height - 4 - (value / max) * (height - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <polygon className="sparkline__area" points={`0,${height} ${points.join(' ')} ${width},${height}`} />
      <polyline className="sparkline__line" points={points.join(' ')} />
    </svg>
  );
}

export function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be refused; the text stays visible to copy by hand.
    }
  };
  return (
    <button type="button" className="copy" onClick={copy} aria-label={`Copy ${label}`}>
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatMs(durationMs) {
  return durationMs === null ? 'n/a' : `${durationMs} ms`;
}
