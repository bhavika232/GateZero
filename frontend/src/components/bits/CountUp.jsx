// A number that eases to its new value whenever `value` changes.
// Written in the style of React Bits' CountUp (`value` here plays the role of its `to` prop).

import { useEffect, useRef, useState } from 'react';

import { usePrefersReducedMotion } from '../../lib/motion.js';

export default function CountUp({ value, duration = 600, className = '' }) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    if (from === value) return undefined;
    if (reduced) {
      current.current = value;
      setShown(value);
      return undefined;
    }
    const startedAt = performance.now();
    let frame;
    const step = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round(from + (value - from) * eased);
      current.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  return <span className={`count-up ${className}`}>{shown.toLocaleString()}</span>;
}
