/** Moonlit dashboard backdrop built from lightweight CSS rather than WebGL. */
export function DashBackground() {
  return (
    <div className="dash-moon-background pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div className="dash-moon-grid absolute inset-0" />
      <div className="dash-moon-horizon absolute inset-x-0 top-0 h-[70vh]" />
    </div>
  );
}
