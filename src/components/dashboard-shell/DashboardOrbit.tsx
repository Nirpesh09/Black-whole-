/** A miniature of the wordmark, with independent orbital trails. */
export function DashboardOrbit() {
  return (
    <div className="bw-planet" aria-hidden="true">
      <svg viewBox="0 0 160 76" fill="none" stroke="currentColor">
        <g transform="rotate(-17 80 38)">
          <ellipse cx="80" cy="38" rx="69" ry="16" strokeDasharray="1 5" opacity=".45" />
          <ellipse cx="80" cy="38" rx="55" ry="12" opacity=".4" />
          <ellipse
            className="bw-satellite"
            cx="80"
            cy="38"
            rx="55"
            ry="12"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray=".1 99.9"
          />
          <circle cx="80" cy="38" r="24" fill="var(--background)" strokeWidth="1.5" />
          <circle cx="80" cy="38" r="20" fill="currentColor" stroke="none" />
          <path d="M25 38a55 12 0 0 0 110 0" stroke="var(--background)" strokeWidth="5" />
          <path d="M25 38a55 12 0 0 0 110 0" strokeWidth="1.6" />
          <path
            className="bw-comet"
            d="M25 38a55 12 0 0 0 110 0"
            strokeWidth="3"
            strokeLinecap="round"
            stroke="var(--orbit)"
            pathLength="100"
            strokeDasharray="16 84"
          />
        </g>
        <path
          className="bw-spark"
          d="M34 9q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7M125 48q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5"
          fill="currentColor"
          stroke="none"
        />
      </svg>
    </div>
  );
}
