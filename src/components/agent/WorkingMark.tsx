/**
 * WorkingMark — the agent's identity mark.
 *
 * A single-source monochrome "orbit" mark: a conic-gradient ring whose
 * bright arc sweeps like a satellite around a breathing ink core, with a
 * soft halo behind it. When idle the ring settles to a quiet 25% opacity
 * and the core rests. Motion exists only while a run is active.
 *
 * Reduced motion: the orbit stops; a static ring + core remains.
 */
export function WorkingMark({
  active = false,
  className = "",
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`agent-working-mark ${className}`}
      data-active={active}
      aria-hidden="true"
    />
  );
}
