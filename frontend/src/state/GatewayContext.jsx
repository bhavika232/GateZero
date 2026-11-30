// One place for everything the screens share: the connection, the agent's tools, gateway
// health, and the calls sent from this tab.
//
// Security notes:
// - The API key lives only in React state. It is never written to localStorage,
//   sessionStorage, the URL or the console, so reloading the tab forgets it.
// - The session log holds what the gateway answered. It is not the audit log: that lives in
//   PostgreSQL and has no read endpoint yet.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { live } from '../lib/api.js';
import { toolNameOf, toRecord, unreachableRecord } from '../lib/records.js';
import { SIM_KEY, simulator } from '../lib/simulator.js';

const GatewayContext = createContext(null);

const UNKNOWN_HEALTH = { gateway: 'unknown', db: 'unknown', pings: [] };
const MAX_LOG = 200;
const MAX_PINGS = 40;

export function GatewayProvider({ children }) {
  const [mode, setMode] = useState(null); // null | 'live' | 'sim'
  const [apiKey, setApiKey] = useState(null);
  const [tools, setTools] = useState([]);
  const [log, setLog] = useState([]);
  const [health, setHealth] = useState(UNKNOWN_HEALTH);
  const [draft, setDraft] = useState(null); // a request body handed to the console
  const nextId = useRef(1);

  const client = mode === 'sim' ? simulator : live;

  const checkHealth = useCallback(async () => {
    const [healthResult, readyResult] = await Promise.allSettled([client.health(), client.ready()]);
    const up = healthResult.status === 'fulfilled' && healthResult.value.status === 200;
    let db = 'unknown';
    if (readyResult.status === 'fulfilled') {
      db = readyResult.value.status === 200 ? 'ready' : 'not_ready';
    }
    setHealth((previous) => ({
      gateway: up ? 'up' : 'down',
      db,
      pings: up
        ? [...previous.pings, healthResult.value.durationMs].slice(-MAX_PINGS)
        : previous.pings,
    }));
  }, [client]);

  const reset = useCallback(() => {
    setLog([]);
    setHealth(UNKNOWN_HEALTH);
    setDraft(null);
    nextId.current = 1;
  }, []);

  /** Verify a key against the real gateway by listing its tools. */
  const connect = useCallback(
    async (key) => {
      let response;
      try {
        response = await live.listTools(key);
      } catch {
        return { ok: false, code: 'UNREACHABLE' };
      }
      if (response.status !== 200) {
        return { ok: false, code: response.json?.error?.code ?? `HTTP_${response.status}` };
      }
      reset();
      setApiKey(key);
      setTools(response.json.tools);
      setMode('live');
      return { ok: true };
    },
    [reset],
  );

  const connectSimulated = useCallback(async () => {
    const response = await simulator.listTools(SIM_KEY);
    reset();
    setApiKey(SIM_KEY);
    setTools(response.json.tools);
    setMode('sim');
  }, [reset]);

  const disconnect = useCallback(() => {
    reset();
    setApiKey(null);
    setTools([]);
    setMode(null);
  }, [reset]);

  /** Send a raw request body through the gateway and add the answer to the session log. */
  const send = useCallback(
    async (rawBody, { omitKey = false } = {}) => {
      let record;
      try {
        record = toRecord(await client.callTool(omitKey ? null : apiKey, rawBody));
      } catch {
        record = unreachableRecord();
      }
      record.id = nextId.current++;
      record.at = Date.now();
      record.tool = record.tool ?? toolNameOf(rawBody);
      setLog((previous) => [record, ...previous].slice(0, MAX_LOG));
      return record;
    },
    [client, apiKey],
  );

  const value = useMemo(
    () => ({
      mode,
      connected: mode !== null,
      tools,
      log,
      health,
      draft,
      setDraft,
      checkHealth,
      connect,
      connectSimulated,
      disconnect,
      send,
    }),
    [mode, tools, log, health, draft, checkHealth, connect, connectSimulated, disconnect, send],
  );

  return <GatewayContext.Provider value={value}>{children}</GatewayContext.Provider>;
}

export function useGateway() {
  const context = useContext(GatewayContext);
  if (context === null) throw new Error('useGateway must be used inside <GatewayProvider>');
  return context;
}

/** Ask the gateway for /health and /ready now, then again every few seconds while visible. */
export function useHealthPolling(intervalMs = 5000) {
  const { checkHealth } = useGateway();
  useEffect(() => {
    checkHealth();
    const timer = setInterval(() => {
      if (!document.hidden) checkHealth();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [checkHealth, intervalMs]);
}
