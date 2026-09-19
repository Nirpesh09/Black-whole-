import { Link } from "@tanstack/react-router";
import { ArrowRight, Heart } from "lucide-react";
import { V } from "./v0-theme";

const ITEMS = [
  { title: "Nebula Analytics", author: "aria", gradient: "linear-gradient(135deg,#6366f1,#22d3ee)", likes: 214 },
  { title: "Pulse CRM", author: "devon", gradient: "linear-gradient(135deg,#8b5cf6,#ec4899)", likes: 187 },
  { title: "Orbit Storefront", author: "mika", gradient: "linear-gradient(135deg,#22d3ee,#34d399)", likes: 342 },
  { title: "Lumen Portfolio", author: "sol", gradient: "linear-gradient(135deg,#f59e0b,#fb7185)", likes: 128 },
  { title: "Vertex Docs", author: "ren", gradient: "linear-gradient(135deg,#0ea5e9,#6366f1)", likes: 96 },
  { title: "Ember Dashboard", author: "kai", gradient: "linear-gradient(135deg,#fb7185,#8b5cf6)", likes: 271 },
];

export function CommunityStrip() {
  const loop = [...ITEMS, ...ITEMS];
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
            From the community
          </h2>
          <p className="text-[12.5px]" style={{ color: V.faint }}>
            Remixable builds shipped with Warp
          </p>
        </div>
        <Link
          to="/showcase"
          className="flex items-center gap-1.5 text-[13px] font-medium transition hover:gap-2.5"
          style={{ color: V.muted }}
        >
          Explore all <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div
        className="group relative overflow-hidden rounded-2xl py-4"
        style={{
          border: `1px solid ${V.border}`,
          background: V.panel,
          maskImage: "linear-gradient(90deg, transparent, black 6%, black 94%, transparent)",
          WebkitMaskImage: "linear-gradient(90deg, transparent, black 6%, black 94%, transparent)",
        }}
      >
        <div className="flex w-max animate-marquee-x gap-3.5 px-3.5 group-hover:[animation-play-state:paused]">
          {loop.map((item, i) => (
            <Link
              key={`${item.title}-${i}`}
              to="/showcase"
              className="w-56 shrink-0 overflow-hidden rounded-xl transition hover:-translate-y-1"
              style={{ background: V.bgSoft, border: `1px solid ${V.border}` }}
            >
              <div className="relative h-24" style={{ background: item.gradient }}>
                <div
                  className="absolute inset-0 opacity-25"
                  style={{ backgroundImage: "radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)", backgroundSize: "14px 14px" }}
                />
              </div>
              <div className="flex items-center justify-between px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold" style={{ color: V.text }}>
                    {item.title}
                  </p>
                  <p className="text-[10.5px]" style={{ color: V.faint }}>
                    by @{item.author}
                  </p>
                </div>
                <span className="flex items-center gap-1 text-[10.5px]" style={{ color: V.muted }}>
                  <Heart className="h-3 w-3" style={{ color: V.rose }} /> {item.likes}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
