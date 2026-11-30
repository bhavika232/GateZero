import { Link } from 'react-router-dom';

export default function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="GateZero home">
      <span className="wordmark__ring" aria-hidden="true" />
      GateZero
    </Link>
  );
}
