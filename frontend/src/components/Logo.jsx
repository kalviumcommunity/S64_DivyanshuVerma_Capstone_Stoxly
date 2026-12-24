// Four crossed ellipses: the smallest rosette that still reads as engraving.
export default function Logo() {
  return (
    <span className="logo">
      <svg viewBox="-16 -16 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        {[0, 45, 90, 135].map((angle) => <ellipse key={angle} rx="14.6" ry="6.2" transform={`rotate(${angle})`} />)}
      </svg>
      Stoxly
    </span>
  );
}
