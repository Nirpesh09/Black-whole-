import { EffectsSwitch } from "@/components/global/Effects";
import { useQuietEffects } from "@/components/global/useQuietEffects";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDown, FileText, Info, LayoutGrid, Newspaper, User } from "lucide-react";

/**
 * Homepage hero — a real, interactive, full-bleed section.
 *
 * The previous hero was a fixed 1440px design scaled down with `zoom` and
 * injected as raw HTML, so on a phone it shrank into a picture and its icon
 * pill was dead spans. This version is live DOM at every width: the sky and
 * grass are background layers (the same artwork, used as a backdrop only),
 * every word is real text, and every control is a real link.
 *
 * The studio card sits the way the old design had it: it rises from behind
 * the grass hill at the bottom of the hero. The grass layer is z-index 3,
 * above the card (z-index 2), exactly like the old `.fld .grass` — the top
 * ~40% of the grass artwork is transparent sky (measured: alpha 0 down to
 * 40% of the image, first blades at ~45%, solid hill from ~55%), so the
 * card's header and stats show above the hill crest and its lower part is
 * tucked behind the hill. The grass is pointer-events:none, so the whole
 * card stays clickable.
 *
 * Mobile geometry (the part a desktop check cannot see): on a phone the
 * content column is short, so without help the card ends up floating fully
 * visible in the middle of the hero with the grass below it. On <=640px the
 * inner column is min-height:100svh and the card gets margin-top:auto, so
 * it is pushed to the bottom of the hero; the grass layer is taller
 * (min(52svh,460px)) and the inner's bottom padding is
 * calc(grass * 0.52 - 100px), which keeps the card's bottom ~100px below
 * the hill crest on any phone height — header and both stats stay visible
 * above the crest, the chat and footer tuck behind it. The crest position
 * is computed from the measured artwork (first solid grass at ~52% of the
 * layer), not guessed. Desktop behaviour is untouched.
 *
 * The headline is a looping typewriter: it types a line, pauses, deletes
 * it, and types the next one. The h1 reserves min-height for the longest
 * line so the layout never jumps, and reduced-motion users get the first
 * line statically. The animated text is aria-hidden; the h1 carries the
 * first line as its accessible name.
 *
 * Destinations are all real routes in this app: "/" (home), "/docs",
 * "/blog", "/about", "/auth" (sign in / start building) and "#live-studio"
 * (the working studio section directly below the hero). The old pill's
 * Instagram / Threads / X icons had no destination anywhere in the repo, so
 * the pill now holds the site's real pages instead of dead social icons.
 * There is no "Works with Claude Code" badge any more — the user asked for
 * it to be removed; Claude Code still appears in the Built-with strip.
 *
 * The studio card shows a real vibe-coding preview, not the pottery
 * workshop example (that example still lives in the LiveStudio section
 * below the hero, untouched): Black Whole studio, live build, Frames 23
 * with the dev/review/draft split, Agent edits today 1,284, and Maya
 * asking the agent to build a coffee-shop landing page.
 *
 * BuiltWithStrip below the hero is the infinite "Built with" strip. Its
 * items are the five the user named: AWS, Amazon Bedrock, Replit, Lovable,
 * Claude Code. Every logo is the brand's real artwork, hotlinked from a
 * stable host and verified to return a real SVG: AWS from Wikimedia
 * Commons (the official AWS logo — it already contains the "aws" wordmark,
 * so it is shown without a second text label), Amazon Bedrock from
 * thesvg.org (the official AWS architecture icon Arch_Amazon-Bedrock_48,
 * CC-BY-ND), Replit and Claude Code from cdn.simpleicons.org, Lovable
 * from lovable.dev's own favicon.svg (the real gradient heart). No logo
 * here is hand-drawn any more. Logos are sized by height (28px, 22px on
 * mobile) with width auto, so wordmarks keep their aspect ratio. Logos bob
 * gently on a staggered delay and lift with a soft glow on hover; all of
 * that is disabled for prefers-reduced-motion users.
 */

const SKY_URL =
  "https://cdn.21st.dev/assets/mirror/11/11c45a6d4420c8c16a29142d3752c02cb4036f56744dcbbbd028bbae1dbed0b1.jpg";
const GRASS_URL =
  "https://cdn.21st.dev/assets/mirror/f0/f0a14beb1df62be62358a7bbc2d92f0f96c1d00acf14fe52683dcebd3fd3e7d0.png";

const CSS = `
.bwh{position:relative;width:100%;min-height:100svh;overflow:hidden;background:linear-gradient(180deg,#a7cbe0 0%,#c3d9ec 55%,#e7f0fc 100%);color:#141414;font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:-.01em}
.bwh *{box-sizing:border-box}
.bwh-sky{position:absolute;inset:0;background-image:url(${SKY_URL});background-size:cover;background-position:center top;pointer-events:none}
.bwh-grass{position:absolute;left:0;right:0;bottom:0;height:min(42%,420px);background-image:url(${GRASS_URL});background-size:cover;background-position:center bottom;pointer-events:none;z-index:3}
.bwh-inner{position:relative;z-index:2;max-width:1120px;margin:0 auto;padding:28px 24px 56px;display:flex;flex-direction:column;align-items:center;text-align:center}
.bwh-nav{width:100%;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.bwh-logo{display:flex;align-items:center;gap:10px;color:#121212;text-decoration:none;font-size:20px;font-weight:500;letter-spacing:-.04em;line-height:1}
.bwh-logo .tile{width:28px;height:28px;display:block;border-radius:8px;box-shadow:0 1px 2px rgba(10,20,30,.12)}
.bwh-pill{display:flex;gap:5px;background:#fff;border-radius:13px;padding:4px;box-shadow:0 1px 2px rgba(20,30,40,.06)}
.bwh-pill a{width:46px;height:48px;border-radius:10px;display:grid;place-items:center;color:#151515;transition:background .2s;text-decoration:none}
.bwh-pill a:hover{background:#f3f3ef}
.bwh-pill a.on{background:#1b1b1b;color:#fff}
.bwh-pill a.user{background:#f6f6f1}
.bwh-pill svg{width:18px;height:18px}
.bwh-getstarted{display:grid;place-items:center;height:48px;padding:0 20px;border-radius:7px;background:#fff;color:#151515;font-size:13px;text-decoration:none;box-shadow:0 1px 2px rgba(20,30,40,.05)}
.bwh-h1{font-family:Newsreader,'Times New Roman',serif;font-variation-settings:'opsz' 72;font-weight:450;letter-spacing:-.04em;font-size:clamp(44px,8vw,96px);line-height:1.04;margin:clamp(56px,10vh,104px) 0 0;min-height:3.1em}
.bwh-caret{display:inline-block;width:.06em;min-width:3px;height:.92em;margin-left:.08em;background:currentColor;vertical-align:-.08em;animation:bwh-blink 1.05s step-end infinite}
@keyframes bwh-blink{50%{opacity:0}}
.bwh-cta{margin-top:36px;display:inline-grid;place-items:center;height:56px;padding:0 30px;border-radius:9px;background:#1e1e1e;color:#fff;font-size:15px;text-decoration:none;transition:transform .2s}
.bwh-cta:hover{transform:translateY(-2px)}
.bwh-studio{margin-top:56px;display:block;width:100%;max-width:880px;background:#fff;border-radius:18px;box-shadow:0 24px 60px rgba(10,20,30,.18);text-align:left;color:#141414;text-decoration:none;overflow:hidden;transition:transform .25s,box-shadow .25s}
.bwh-studio:hover{transform:translateY(-3px);box-shadow:0 32px 70px rgba(10,20,30,.22)}
.bwh-studio-head{display:flex;align-items:center;gap:10px;padding:18px 22px;border-bottom:1px solid #ececec}
.bwh-studio-head .dot{width:28px;height:28px;border-radius:8px;background:#0b0b0f;display:grid;place-items:center;color:#fafafa;font-size:13px;font-weight:600}
.bwh-studio-head b{font-size:15px;font-weight:600}
.bwh-studio-head small{display:block;font-size:11px;color:#6b6b6b;font-weight:400}
.bwh-live{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#1d7a3a}
.bwh-live i{width:8px;height:8px;border-radius:50%;background:#22a355;animation:bwh-pulse 1.8s ease-in-out infinite}
@keyframes bwh-pulse{0%,100%{box-shadow:0 0 0 0 rgba(34,163,85,.45)}50%{box-shadow:0 0 0 5px rgba(34,163,85,0)}}
.bwh-studio-grid{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#ececec}
.bwh-studio-cell{background:#fff;padding:20px 22px}
.bwh-studio-cell .lb{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#6b6b6b}
.bwh-studio-cell .big{font-size:34px;font-weight:600;margin-top:8px}
.bwh-studio-cell .sub{font-size:12px;color:#6b6b6b;margin-top:6px;line-height:1.45}
.bwh-studio-chat{padding:20px 22px;border-top:1px solid #ececec;display:grid;gap:12px}
.bwh-msg{background:#f4f4f4;border-radius:9px;padding:10px 12px;font-size:13px;line-height:1.45}
.bwh-msg .t{display:flex;gap:6px;font-weight:600;font-size:12px}
.bwh-msg .t span{font-weight:400;color:#9a9a9a}
.bwh-msg p{margin-top:4px;color:#262626}
.bwh-msg p b{font-weight:500;color:#3b55f0}
.bwh-msg.done{background:#fff;border:1px solid #ececec}
.bwh-studio-try{display:flex;align-items:center;justify-content:center;gap:8px;padding:14px;border-top:1px solid #ececec;font-size:13px;font-weight:600;color:#1e1e1e}
.bwh-studio-try svg{width:15px;height:15px}
@media(max-width:640px){
  .bwh-inner{padding:20px 16px calc(min(52svh,460px)*0.52 - 100px);min-height:100svh}
  .bwh-grass{height:min(52svh,460px)}
  .bwh-h1{min-height:4.2em}
  .bwh-pill{order:3;margin:4px auto 0}
  .bwh-pill a{width:42px;height:44px}
  .bwh-studio{margin-top:auto}
  .bwh-studio-head{padding:14px 16px}
  .bwh-studio-cell{padding:14px 16px}
  .bwh-studio-cell .big{font-size:28px;margin-top:6px}
  .bwh-studio-chat{padding:14px 16px;gap:8px}
  .bwh-msg{padding:8px 10px;font-size:12px}
  .bwh-studio-try{display:none}
  .bws{padding:14px 0}
  .bws-track{gap:36px}
  .bws-track>span{font-size:20px}
  .bws-logo img{height:22px}
}
@media(prefers-reduced-motion:reduce){.bwh-cta,.bwh-studio{transition:none}.bwh-caret{animation:none}.bwh-live i{animation:none}.bws-track{animation:none}.bws-logo{animation:none}.bws-logo img{transition:none}}
.bws{overflow:hidden;background:#fdfdfd;border-bottom:1px solid #ececec;padding:20px 0;mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);font-family:Inter,system-ui,sans-serif}
.bws-track{display:flex;gap:56px;width:max-content;animation:bws 30s linear infinite}
.bws:hover .bws-track{animation-play-state:paused}
.bws-track>span{font-family:Newsreader,'Times New Roman',serif;font-weight:450;letter-spacing:-.04em;font-size:26px;white-space:nowrap;color:#2a2a2a}
.bws-track>span::after{content:"✦";margin-left:56px;color:#d97757;font-size:13px}
.bws-track>span.lab{font-family:'JetBrains Mono',monospace;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#627e4a;align-self:center}
.bws-item{display:inline-flex;align-items:center;gap:12px}
.bws-logo{display:inline-flex;align-items:center;justify-content:center;animation:bws-bob 2.6s ease-in-out infinite}
.bws-logo img{display:block;height:28px;width:auto;transition:transform .25s,filter .25s}
.bws-item:hover .bws-logo img{transform:scale(1.18);filter:drop-shadow(0 2px 8px rgba(217,119,87,.45))}
@keyframes bws{to{transform:translateX(-50%)}}
@keyframes bws-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
`;

/**
 * The five brands in the "Built with" strip, each with its real logo.
 * Every src is the brand's official artwork, hotlinked from a stable host
 * and verified to return HTTP 200 with image/svg+xml:
 * - AWS: the official AWS logo on Wikimedia Commons. It already contains
 *   the "aws" wordmark, so `wordmark` brands are shown without a second
 *   text label next to the image.
 * - Amazon Bedrock: the official AWS architecture icon
 *   (Arch_Amazon-Bedrock_48) from thesvg.org's Authentic Brand Logos set,
 *   sourced from AWS and CC-BY-ND licensed.
 * - Replit, Claude Code: official Simple Icons SVGs (cdn.simpleicons.org).
 * - Lovable: lovable.dev's own favicon.svg — the real gradient heart.
 * Logos are sized by height with width auto, so wordmarks keep their
 * aspect ratio. Nothing here is hand-drawn any more.
 */
type BuiltWithBrand = {
  name: string;
  /** Official logo URL, verified 200 + image/svg+xml. */
  src: string;
  /** The logo already contains the brand wordmark — show the image alone. */
  wordmark?: boolean;
};

const BUILT_WITH: BuiltWithBrand[] = [
  {
    name: "AWS",
    src: "https://upload.wikimedia.org/wikipedia/commons/9/93/Amazon_Web_Services_Logo.svg",
    wordmark: true,
  },
  {
    name: "Amazon Bedrock",
    src: "https://thesvg.org/icons/aws-amazon-bedrock/default.svg",
  },
  { name: "Replit", src: "https://cdn.simpleicons.org/replit" },
  { name: "Lovable", src: "https://lovable.dev/favicon.svg" },
  { name: "Claude Code", src: "https://cdn.simpleicons.org/claude" },
];

/** The logo mark for one strip brand. External SVGs load as images, so
 *  their internal ids never collide across the two loop copies. */
function BrandMark({ brand }: { brand: BuiltWithBrand }) {
  return (
    <img src={brand.src} alt={`${brand.name} logo`} height={28} loading="lazy" draggable={false} />
  );
}

/** The looping typewriter headline. Types a line at ~55ms/char, pauses
 *  1.6s on the full line, deletes it at ~25ms/char, pauses 0.5s empty,
 *  then types the next line, forever. The first line is shown fully for
 *  1.6s before the first delete, and server-side render (and
 *  prefers-reduced-motion users) get the first line statically. */
const TYPE_LINES = [
  "The AI builder for people and AI agents. Build together, live",
  "Describe your idea. Get a real website in seconds.",
  "Prompt in plain English. Ship it live, together.",
  "You dream it. The agent builds it, live.",
];

function useTypewriterHeadline() {
  const quiet = useQuietEffects();
  const [text, setText] = useState(TYPE_LINES[0]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (quiet) {
      setText(TYPE_LINES[0]);
      return;
    }
    let line = 0;
    let len = TYPE_LINES[0].length;
    let deleting = true;
    let alive = true;
    let timer = 0;
    const step = () => {
      if (!alive) return;
      if (deleting) {
        len -= 1;
        setText(TYPE_LINES[line].slice(0, Math.max(0, len)));
        if (len <= 0) {
          deleting = false;
          line = (line + 1) % TYPE_LINES.length;
          timer = window.setTimeout(step, 500);
        } else {
          timer = window.setTimeout(step, 25);
        }
      } else {
        len += 1;
        setText(TYPE_LINES[line].slice(0, len));
        if (len >= TYPE_LINES[line].length) {
          deleting = true;
          timer = window.setTimeout(step, 1600);
        } else {
          timer = window.setTimeout(step, 55);
        }
      }
    };
    timer = window.setTimeout(step, 1600);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [quiet]);
  return text;
}

export function Hero() {
  const headline = useTypewriterHeadline();
  return (
    <section className="bwh" aria-label="Black Whole">
      <style>{CSS}</style>
      <div className="bwh-sky" aria-hidden="true" />
      <div className="bwh-sky-art" aria-hidden="true">
        <svg viewBox="0 0 1200 640" preserveAspectRatio="none" fill="none">
          <path
            className="bwh-trail"
            d="M-20 188 Q110 254 118 360 T320 548 T786 502 T1070 333 Q1120 90 1260 172"
          />
          <path
            className="bwh-streak"
            pathLength="100"
            d="M-20 188 Q110 254 118 360 T320 548 T786 502 T1070 333 Q1120 90 1260 172"
          />
        </svg>
        {[
          [8, 31, 24],
          [15, 70, 12],
          [88, 57, 25],
          [93, 26, 15],
          [6, 57, 9],
          [81, 75, 11],
          [25, 19, 12],
          [73, 16, 16],
        ].map(([x, y, size], i) => (
          <i
            key={i}
            style={{ left: x + "%", top: y + "%", width: size, animationDelay: -i * 0.58 + "s" }}
          />
        ))}
      </div>
      <div className="bwh-grass" aria-hidden="true" />
      <div className="bwh-inner">
        <header className="bwh-nav">
          <Link to="/" className="bwh-logo" aria-label="Black Whole home">
            <svg className="tile" viewBox="0 0 24 24" aria-hidden="true">
              <rect width="24" height="24" rx="6.5" fill="#0b0b0f" />
              <ellipse
                cx="12"
                cy="12"
                rx="9"
                ry="3.4"
                transform="rotate(-20 12 12)"
                fill="none"
                stroke="#fafafa"
                strokeWidth="1.8"
              />
              <circle cx="12" cy="12" r="4.2" fill="#0b0b0f" stroke="#fafafa" strokeWidth=".6" />
            </svg>
            <span>Black Whole</span>
          </Link>
          <nav className="bwh-pill" aria-label="Site">
            <Link to="/" className="on" aria-label="Home" title="Home" aria-current="page">
              <LayoutGrid />
            </Link>
            <Link to="/docs" aria-label="Docs" title="Docs">
              <FileText />
            </Link>
            <Link to="/blog" aria-label="Blog" title="Blog">
              <Newspaper />
            </Link>
            <Link to="/about" aria-label="About" title="About">
              <Info />
            </Link>
            <Link to="/auth" className="user" aria-label="Sign in" title="Sign in">
              <User />
            </Link>
            <EffectsSwitch />
          </nav>
          <Link to="/auth" className="bwh-getstarted">
            Get started
          </Link>
        </header>

        <h1 className="bwh-h1" aria-label={TYPE_LINES[0]}>
          <span aria-hidden="true">{headline}</span>
          <span className="bwh-caret" aria-hidden="true" />
        </h1>

        <div className="bwh-actions">
          <Link to="/auth" className="bwh-cta">
            Start building
          </Link>
          <a href="#watch-build" className="bwh-watch">
            Watch it build <ArrowDown size={15} />
          </a>
        </div>

        <a className="bwh-studio" href="#live-studio" aria-label="Try the live studio below">
          <div className="bwh-studio-head">
            <span className="dot" aria-hidden="true">
              B
            </span>
            <div>
              <b>Black Whole studio</b>
              <small>Live build · Coffee shop landing page</small>
            </div>
            <span className="bwh-live">
              <i aria-hidden="true" />
              Live
            </span>
          </div>
          <div className="bwh-studio-grid">
            <div className="bwh-studio-cell">
              <span className="lb">Frames</span>
              <div className="big">23</div>
              <div className="sub">12 ready for dev · 10 in review · 1 draft</div>
            </div>
            <div className="bwh-studio-cell">
              <span className="lb">Agent edits · Today</span>
              <div className="big">1,284</div>
              <div className="sub">Shipped while you watch</div>
            </div>
          </div>
          <div className="bwh-studio-chat">
            <div className="bwh-msg">
              <div className="t">
                Maya <span>#hero-v2</span>
              </div>
              <p>
                <b>@agent</b> build me a landing page for a coffee shop
              </p>
            </div>
            <div className="bwh-msg done">
              <div className="t">
                Agent <span>just now</span>
              </div>
              <p>Done — hero, menu and booking are live.</p>
            </div>
          </div>
          <span className="bwh-studio-try">
            Try the live studio <ArrowDown />
          </span>
        </a>
      </div>
    </section>
  );
}

/**
 * Infinite "Built with" strip, rendered directly below the hero (before the
 * live studio). The track holds two identical copies of the item list and
 * animates translateX(-50%), so the loop is seamless — the second copy takes
 * over exactly where the first ends. Pauses on hover; disabled entirely for
 * reduced-motion users. Same pattern as the features marquee in
 * src/routes/index.tsx, so the two strips behave identically.
 *
 * Every brand item is its real logo (plus its name, except AWS, whose logo
 * already is the wordmark). The logos bob gently (staggered delay per
 * position, so the wave travels along the strip) and lift with a soft glow
 * on hover; the bob and the hover lift are on different elements, so they
 * never fight. The strip itself is decorative and duplicated for the loop,
 * so it stays aria-hidden like before — the alt on each logo is still in
 * the DOM for the day that changes, and for any tooling that reads the
 * markup.
 */
export function BuiltWithStrip() {
  // One copy = label + brands; the track holds two identical copies so the
  // -50% loop is seamless.
  const copy: Array<{ t: string; lab: boolean; brand?: BuiltWithBrand }> = [
    { t: "Built with", lab: true },
    ...BUILT_WITH.map((brand) => ({ t: brand.name, lab: false, brand })),
  ];
  const items = [...copy, ...copy];
  return (
    <div className="bws" aria-hidden="true">
      <style>{CSS}</style>
      <div className="bws-track">
        {items.map((w, i) => (
          <span key={i} className={w.lab ? "lab" : "bws-item"}>
            {w.brand ? (
              <>
                <span
                  className="bws-logo"
                  style={{ animationDelay: `${(i % copy.length) * 0.3}s` }}
                >
                  <BrandMark brand={w.brand} />
                </span>
                {w.brand.wordmark ? null : w.t}
              </>
            ) : (
              w.t
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export default Hero;
