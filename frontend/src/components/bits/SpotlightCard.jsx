// A panel with a soft light that follows the pointer.
// Written in the style of React Bits' SpotlightCard. `tone` picks the light's colour.

import { useRef } from 'react';

export default function SpotlightCard({ tone = 'blue', className = '', children, ...rest }) {
  const ref = useRef(null);

  const onPointerMove = (event) => {
    const box = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--mx', `${event.clientX - box.left}px`);
    ref.current.style.setProperty('--my', `${event.clientY - box.top}px`);
  };

  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      className={`spotlight spotlight--${tone} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
