/** A monochrome agent mark. Motion exists only while a run is active. */
export function WorkingMark({ active = false, className = "" }: { active?: boolean; className?: string }) {
  return (
    <span className={`agent-working-mark ${className}`} data-active={active} aria-hidden="true">
      <span /><span /><span /><span />
    </span>
  );
}