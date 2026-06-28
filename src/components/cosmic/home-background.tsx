import { Suspense, lazy } from "react";

const FlowerField3D = lazy(() =>
  import("./flower-field-3d").then((m) => ({ default: m.FlowerField3D }))
);

export function HomeBackground({ entered: _entered }: { entered?: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">

      {/* ── The anime flower field image ── */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url('/flower-field.jpg')",
          backgroundSize: "cover",
          backgroundPosition: "center 30%",
          backgroundRepeat: "no-repeat",
        }}
      />

      {/* Soft top gradient so nav + hero text stays readable */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "38%",
          background:
            "linear-gradient(to bottom, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.18) 60%, transparent 100%)",
        }}
      />

      {/* Subtle bottom vignette to ground the scene */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "22%",
          background:
            "linear-gradient(to top, rgba(255,248,245,0.65) 0%, transparent 100%)",
        }}
      />

      {/* ── Animated floating petals ── */}
      <Suspense fallback={null}>
        <FlowerField3D />
      </Suspense>
    </div>
  );
}
