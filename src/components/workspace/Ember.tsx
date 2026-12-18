import { useId } from "react";

/** Nested orbits share a centre, so switching operations never moves the mark. */
export function Ember({ active = false }: { active?: boolean }) {
  const id = useId();
  return (
    <span className="um-ember" aria-hidden="true" data-active={active}>
      <svg viewBox="0 0 100 100" fill="none">
        <defs>
          <linearGradient id={id} x1="0%" x2="100%" y1="0%" y2="80%">
            <stop stopColor="#ffdbab" />
            <stop offset=".34" stopColor="#f89e54" />
            <stop offset=".64" stopColor="#924320" />
            <stop offset="1" stopColor="#ffe4c1" />
          </linearGradient>
        </defs>
        <g transform="rotate(-26 50 50)" stroke={`url(#${id})`}>
          <circle cx="50" cy="50" r="26" fill="#100b08" strokeWidth="2" />
          <circle cx="50" cy="50" r="22" strokeOpacity=".5" />
          {[0, 1, 2, 3, 4].map((n) => (
            <ellipse
              key={n}
              className="um-band"
              cx="50"
              cy="50"
              rx={47 - n * 2.7}
              ry={10 + n * 1.9}
              strokeWidth={n === 2 ? 2.6 : 1.4}
              pathLength="100"
              strokeDasharray="62 7 29 2"
              style={{ animationDelay: `${-n * 1.23}s` }}
            />
          ))}
          <path d="M24 50a26 26 0 0 1 52 0" strokeWidth="2.8" fill="#100b08" />
          <path d="M29 49a21 21 0 0 1 42 0" strokeOpacity=".65" />
          <path
            className="um-flare"
            d="M8 50c0 20 84 20 84 0"
            stroke="#ffe7c4"
            strokeWidth="2.8"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray="14 86"
          />
        </g>
      </svg>
    </span>
  );
}
