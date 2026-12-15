import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Pause,
  Play,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useQuietEffects } from "@/components/global/useQuietEffects";
import { getTemplateUsageCounts } from "@/lib/template-usage.functions";
import { WEBSITE_TEMPLATES, type WebsiteTemplate } from "@/lib/website-templates/catalog";

// The artwork shows a category example. The launch brief is the catalog entry.
const featured = [
  ["nebula", "AI dashboard", "startup"],
  ["june-park", "Creative portfolio", "portfolio"],
  ["ember-oak", "Restaurant", "restaurant"],
  ["studio-mono", "Digital agency", "agency"],
  ["velvet-oak", "Online store", "ecommerce"],
  ["forge", "Fitness studio", "fitness"],
  ["the-slow-post", "Editorial blog", "blog"],
  ["loopay", "SaaS landing page", "saas"],
].map(([id, title, image]) => ({
  template: WEBSITE_TEMPLATES.find((item) => item.id === id)!,
  title,
  src: "/templates/thumbs/" + image + ".jpg",
}));

function advance(track: HTMLDivElement, direction: number, quiet: boolean) {
  const [first, second] = track.children;
  const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
  const end = track.scrollWidth - track.clientWidth;
  let left = track.scrollLeft + direction * step;
  if (direction > 0 && track.scrollLeft >= end - 2) left = 0;
  if (direction < 0 && track.scrollLeft <= 2) left = end;
  track.scrollTo({ left, behavior: quiet ? "auto" : "smooth" });
}

export function TemplateGallery({
  onUse,
  starting,
}: {
  onUse: (template: WebsiteTemplate) => void;
  starting: boolean;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [selected, select] = useState<(typeof featured)[number]>();
  const [manual, setManual] = useState(false);
  const quiet = useQuietEffects();
  const getUsage = useServerFn(getTemplateUsageCounts);
  const { data: counts } = useQuery({
    queryKey: ["template-usage"],
    queryFn: () => getUsage(),
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });

  useEffect(() => {
    const track = rail.current;
    if (quiet || manual || !track || selected) return;
    let visible = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.5;
      },
      { threshold: 0.5 },
    );
    observer.observe(track);
    const timer = window.setInterval(() => {
      if (!visible || document.hidden || track.parentElement?.matches(":hover, :focus-within"))
        return;
      if (document.activeElement?.matches("textarea, input")) return;
      advance(track, 1, false);
    }, 8500);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [quiet, manual, selected]);

  function move(direction: number) {
    setManual(true);
    if (rail.current) advance(rail.current, direction, quiet);
  }

  return (
    <section className="bwd-section bwd-gallery" aria-label="Featured templates">
      <div className="bwd-section-head">
        <h2>Featured templates</h2>
        <div className="bwd-gallery-tools">
          <Link to="/templates">
            View all <span>({WEBSITE_TEMPLATES.length})</span>
            <ArrowUpRight />
          </Link>
          {!quiet && (
            <button
              aria-label={manual ? "Resume template scrolling" : "Pause template scrolling"}
              onClick={() => setManual(!manual)}
            >
              {manual ? <Play /> : <Pause />}
            </button>
          )}
          <button aria-label="Previous templates" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Next templates" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div
        className="bwd-rail"
        ref={rail}
        onPointerDown={() => setManual(true)}
        onWheel={(e) => {
          if (e.deltaX) setManual(true);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const index = Array.from(e.currentTarget.children).indexOf(e.target as Element);
          const next =
            (index + (e.key === "ArrowRight" ? 1 : -1) + featured.length) % featured.length;
          setManual(true);
          const button = e.currentTarget.children[next] as HTMLElement;
          button.focus({ preventScroll: true });
          button.scrollIntoView({
            block: "nearest",
            inline: "nearest",
            behavior: quiet ? "auto" : "smooth",
          });
        }}
      >
        {featured.map((item, index) => (
          <button
            key={item.template.id}
            className="bwd-example"
            aria-haspopup="dialog"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setManual(true);
              select(item);
            }}
          >
            <span className="bwd-art">
              <img
                src={item.src}
                alt=""
                width="800"
                height="600"
                loading={index < 3 ? "eager" : "lazy"}
                decoding="async"
              />
            </span>
            <span className="bwd-caption">
              {item.title}
              {!!counts?.[item.template.id] && (
                <small>
                  <Layers /> {counts[item.template.id].toLocaleString()}{" "}
                  {counts[item.template.id] === 1 ? "use" : "uses"}
                </small>
              )}
              <ArrowUpRight />
            </span>
          </button>
        ))}
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        {selected && (
          <DialogContent
            className="bw-studio bwd-preview"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus({ preventScroll: true });
            }}
          >
            <DialogTitle>{selected.title}</DialogTitle>
            <DialogDescription>
              {selected.template.name} · {selected.template.tagline}
            </DialogDescription>
            <img src={selected.src} alt={selected.title + " design example"} />
            <button
              className="bwd-use"
              disabled={starting}
              onClick={() => onUse(selected.template)}
            >
              {starting ? "Starting project…" : "Use template"} <ArrowRight size={16} />
            </button>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
