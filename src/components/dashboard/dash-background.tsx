/** Moonlit dashboard backdrop built from lightweight CSS rather than WebGL. */
export function DashBackground() {
  return (
    <div className="dash-command-background pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div className="dash-command-grid absolute inset-0" />
      <div className="dash-command-scan absolute inset-x-0 top-0 h-px" />
    </div>
  );
}
