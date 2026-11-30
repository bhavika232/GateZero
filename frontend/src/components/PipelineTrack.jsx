// The gateway's checkpoints as one ordered track.
//
// Two uses:
//  - On the homepage (`onSelect` given) each checkpoint is a button that shows its details.
//  - In the console (`trace` given, `compact`) it shows how far one call got.

import { STAGES } from '../lib/pipeline.js';

const STATE_TEXT = {
  built: 'runs today',
  planned: 'planned',
  passed: 'passed',
  blocked: 'blocked here',
  failed: 'failed here',
  unreached: 'not reached',
};

export default function PipelineTrack({ trace, selectedId, onSelect, compact = false, label }) {
  return (
    <ol className={`track ${compact ? 'track--compact' : ''}`} aria-label={label}>
      {STAGES.map((stage, index) => {
        const state = trace ? trace[stage.id] : stage.built ? 'built' : 'planned';
        const selected = stage.id === selectedId;
        const inner = (
          <>
            <span className="track__bar" aria-hidden="true" />
            <span className="track__number">{index + 1}</span>
            <span className="track__name">{stage.name}</span>
            <span className="sr-only">, {STATE_TEXT[state]}</span>
          </>
        );
        return (
          <li
            key={stage.id}
            className={`track__stage track__stage--${state} ${selected ? 'is-selected' : ''}`}
            title={compact ? `${stage.name}: ${STATE_TEXT[state]}` : undefined}
          >
            {onSelect ? (
              <button type="button" aria-pressed={selected} onClick={() => onSelect(stage.id)}>
                {inner}
              </button>
            ) : (
              <div>{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
