/** Bright blue ambient backdrop without the previous smoke/WebGL effect. */
export function DashBackground() {
  return (
    <div className="dash-blue-background pointer-events-none fixed inset-0 overflow-hidden bg-background" aria-hidden="true">
      <div className="dash-blue-grid absolute inset-0" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-dash-blue/25 to-transparent" />
    </div>
  );
}
