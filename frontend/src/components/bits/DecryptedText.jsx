// Text that resolves out of scrambled characters, left to right.
//
// Written for GateZero in the style of React Bits' DecryptedText so the real component can be
// dropped in later: same idea, `text` and `speed` props.
//
// Only a short window of characters is scrambled at a time and the rest of the string keeps
// its place invisibly, so lines don't re-wrap while the effect runs. Screen readers get the
// plain text once.

import { useEffect, useState } from 'react';

import { usePrefersReducedMotion } from '../../lib/motion.js';

const GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const WINDOW = 5;

function scramble(chunk) {
  return chunk.replace(/\S/g, () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]);
}

export default function DecryptedText({ text, speed = 30, delay = 0, className = '' }) {
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(reduced ? text.length : 0);

  useEffect(() => {
    if (reduced) {
      setRevealed(text.length);
      return undefined;
    }
    setRevealed(0);
    let count = 0;
    let interval;
    const timeout = setTimeout(() => {
      interval = setInterval(() => {
        count += 1;
        setRevealed(count);
        if (count >= text.length) clearInterval(interval);
      }, speed);
    }, delay);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [text, speed, delay, reduced]);

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, revealed)}
        <span className="decrypt-scramble">{scramble(text.slice(revealed, revealed + WINDOW))}</span>
        <span className="decrypt-rest">{text.slice(revealed + WINDOW)}</span>
      </span>
    </span>
  );
}
