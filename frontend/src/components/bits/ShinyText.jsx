// Muted text with a slow highlight sweeping across it. Used for "waiting" states.
// Written in the style of React Bits' ShinyText. The animation lives in styles/base.css.

export default function ShinyText({ text, className = '' }) {
  return <span className={`shiny-text ${className}`}>{text}</span>;
}
