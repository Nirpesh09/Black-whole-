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
 * ~40% of the grass artwork is transparent sky, so the card's header and
 * stats show above the hill crest and its lower part is tucked behind the
 * hill. The grass is pointer-events:none, so the whole card stays clickable.
 *
 * Destinations are all real routes in this app: "/" (home), "/docs",
 * "/blog", "/about", "/auth" (sign in / start building) and "#live-studio"
 * (the working studio section directly below the hero). The old pill's
 * Instagram / Threads / X icons had no destination anywhere in the repo, so
 * the pill now holds the site's real pages instead of dead social icons.
 *
 * BuiltWithStrip below the hero is the infinite "Built with" strip from the
 * old homepage. Its exact items were not found anywhere in the repo (the
 * old landing file has no "Built with" strip; "Amazon Bedrock" appears only
 * as a provider name), so it uses the items the user named: AWS, Amazon
 * Bedrock, Replit, Lovable, Claude Code. (A later commit briefly swapped the
 * list for React / TypeScript / TanStack Start / Supabase / Lovable; the
 * user's five are restored here, since that is the list live on the site
 * and the one the user asked to add logos to.)
 *
 * Every strip item carries its brand logo. Replit and Claude Code use their
 * official Simple Icons SVGs (cdn.simpleicons.org — verified to load).
 * AWS, Amazon Bedrock and Lovable have no Simple Icons entry, so they use
 * small inline marks drawn in the brands' own colours: the AWS smile arrow,
 * layered strata for Bedrock, and Lovable's gradient heart (its real mark —
 * an orange-to-pink-to-red-to-blue gradient heart beside the wordmark).
 * No logo is hotlinked from a random host and no expiring URL is used.
 * Logos bob gently on a staggered delay and lift with a soft glow on hover;
 * all of that is disabled for prefers-reduced-motion users.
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
.bwh-badge{margin-top:clamp(48px,9vh,96px);display:flex;align-items:center;gap:6px;background:#fff;border-radius:4px;padding:8px 10px;font-size:13px;color:#161616}
.bwh-badge .mk{color:#d97757;display:grid;place-items:center}
.bwh-badge .mono{font-family:'JetBrains Mono',monospace;font-size:12px}
.bwh-h1{font-family:Newsreader,'Times New Roman',serif;font-variation-settings:'opsz' 72;font-weight:450;letter-spacing:-.04em;font-size:clamp(44px,8vw,96px);line-height:1.04;margin:28px 0 0}
.bwh-cta{margin-top:36px;display:inline-grid;place-items:center;height:56px;padding:0 30px;border-radius:9px;background:#1e1e1e;color:#fff;font-size:15px;text-decoration:none;transition:transform .2s}
.bwh-cta:hover{transform:translateY(-2px)}
.bwh-studio{margin-top:56px;display:block;width:100%;max-width:880px;background:#fff;border-radius:18px;box-shadow:0 24px 60px rgba(10,20,30,.18);text-align:left;color:#141414;text-decoration:none;overflow:hidden;transition:transform .25s,box-shadow .25s}
.bwh-studio:hover{transform:translateY(-3px);box-shadow:0 32px 70px rgba(10,20,30,.22)}
.bwh-studio-head{display:flex;align-items:center;gap:10px;padding:18px 22px;border-bottom:1px solid #ececec}
.bwh-studio-head .dot{width:28px;height:28px;border-radius:8px;background:#0b0b0f;display:grid;place-items:center;color:#fafafa;font-size:13px;font-weight:600}
.bwh-studio-head b{font-size:15px;font-weight:600}
.bwh-studio-head small{display:block;font-size:11px;color:#6b6b6b;font-weight:400}
.bwh-studio-head .page{margin-left:auto;font-size:13px;color:#3c3c3c}
.bwh-studio-head .page em{font-style:normal;color:#6b6b6b;margin-right:4px}
.bwh-studio-grid{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#ececec}
.bwh-studio-cell{background:#fff;padding:20px 22px}
.bwh-studio-cell .lb{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#6b6b6b}
.bwh-studio-cell .nums{display:flex;gap:28px;margin-top:12px}
.bwh-studio-cell .num b{display:block;font-size:26px;font-weight:600}
.bwh-studio-cell .num small{font-size:11px;color:#6b6b6b}
.bwh-studio-cell .big{font-size:34px;font-weight:600;margin-top:8px}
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
  .bwh-inner{padding:20px 16px 40px}
  .bwh-pill{order:3;margin:4px auto 0}
  .bwh-pill a{width:42px;height:44px}
  .bwh-studio-grid{grid-template-columns:1fr}
  .bwh-studio-cell .nums{gap:20px}
  .bwh-studio-head .page{display:none}
  .bws{padding:14px 0}
  .bws-track{gap:36px}
  .bws-track>span{font-size:20px}
  .bws-logo img,.bws-logo svg{width:22px;height:22px}
}
@media(prefers-reduced-motion:reduce){.bwh-cta,.bwh-studio{transition:none}.bws-track{animation:none}.bws-logo{animation:none}.bws-logo img,.bws-logo svg{transition:none}}
.bws{overflow:hidden;background:#fdfdfd;border-bottom:1px solid #ececec;padding:20px 0;mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);font-family:Inter,system-ui,sans-serif}
.bws-track{display:flex;gap:56px;width:max-content;animation:bws 30s linear infinite}
.bws:hover .bws-track{animation-play-state:paused}
.bws-track>span{font-family:Newsreader,'Times New Roman',serif;font-weight:450;letter-spacing:-.04em;font-size:26px;white-space:nowrap;color:#2a2a2a}
.bws-track>span::after{content:"✦";margin-left:56px;color:#d97757;font-size:13px}
.bws-track>span.lab{font-family:'JetBrains Mono',monospace;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#627e4a;align-self:center}
.bws-item{display:inline-flex;align-items:center;gap:12px}
.bws-logo{display:inline-flex;align-items:center;justify-content:center;animation:bws-bob 2.6s ease-in-out infinite}
.bws-logo img,.bws-logo svg{display:block;width:28px;height:28px;transition:transform .25s,filter .25s}
.bws-item:hover .bws-logo img,.bws-item:hover .bws-logo svg{transform:scale(1.18);filter:drop-shadow(0 2px 8px rgba(217,119,87,.45))}
@keyframes bws{to{transform:translateX(-50%)}}
@keyframes bws-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
`;

/**
 * The five brands in the "Built with" strip, each with its logo.
 * kind "img" = the brand's official Simple Icons SVG, hotlinked from the
 * stable cdn.simpleicons.org host (verified to return a real SVG).
 * kind "svg" = a small inline mark drawn in the brand's own colours, used
 * only where Simple Icons has no entry for the brand (AWS, Amazon Bedrock
 * and Lovable all 404 there — checked, not guessed).
 */
type BuiltWithBrand = {
  name: string;
  kind: "img" | "svg";
  /** Simple Icons URL, for kind "img". */
  src?: string;
  /** Which inline mark to draw, for kind "svg". */
  mark?: "aws" | "bedrock" | "lovable";
};

const BUILT_WITH: BuiltWithBrand[] = [
  { name: "AWS", kind: "svg", mark: "aws" },
  { name: "Amazon Bedrock", kind: "svg", mark: "bedrock" },
  { name: "Replit", kind: "img", src: "https://cdn.simpleicons.org/replit" },
  { name: "Lovable", kind: "svg", mark: "lovable" },
  { name: "Claude Code", kind: "img", src: "https://cdn.simpleicons.org/claude" },
];

/** The logo mark for one strip brand. `uid` keeps the Lovable gradient id unique across the two loop copies. */
function BrandMark({ brand, uid }: { brand: BuiltWithBrand; uid: string }) {
  if (brand.kind === "img") {
    return (
      <img
        src={brand.src}
        alt={`${brand.name} logo`}
        width={28}
        height={28}
        loading="lazy"
        draggable={false}
      />
    );
  }
  if (brand.mark === "aws") {
    // The AWS smile arrow, in AWS orange — the name beside it reads "AWS".
    return (
      <svg viewBox="0 0 24 24" width={28} height={28} role="img" aria-label="AWS logo">
        <path
          d="M3 14.5 Q12 20.5 21 14.5"
          fill="none"
          stroke="#FF9900"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M21 14.5 L17.2 13.6 L19.4 16.6 Z" fill="#FF9900" />
      </svg>
    );
  }
  if (brand.mark === "bedrock") {
    // Layered strata in Amazon's colours, suggesting bedrock layers.
    return (
      <svg viewBox="0 0 24 24" width={28} height={28} role="img" aria-label="Amazon Bedrock logo">
        <rect x="3" y="4" width="18" height="4" rx="1.5" fill="#FF9900" />
        <rect x="3" y="10" width="18" height="4" rx="1.5" fill="#146EB4" />
        <rect x="3" y="16" width="18" height="4" rx="1.5" fill="#232F3E" />
      </svg>
    );
  }
  // Lovable's real mark: a gradient heart (orange → pink → red → blue).
  return (
    <svg viewBox="0 0 24 24" width={28} height={28} role="img" aria-label="Lovable logo">
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FE7B02" />
          <stop offset="0.45" stopColor="#FF66F4" />
          <stop offset="0.75" stopColor="#FF0105" />
          <stop offset="1" stopColor="#4B73FF" />
        </linearGradient>
      </defs>
      <path
        d="M12 21 C7 16.5 3 13.3 3 9.3 C3 6.4 5.2 4.5 7.8 4.5 C9.6 4.5 11.2 5.6 12 7 C12.8 5.6 14.4 4.5 16.2 4.5 C18.8 4.5 21 6.4 21 9.3 C21 13.3 17 16.5 12 21 Z"
        fill={`url(#${uid})`}
      />
    </svg>
  );
}

export function Hero() {
  return (
    <section className="bwh" aria-label="Black Whole">
      <style>{CSS}</style>
      <div className="bwh-sky" aria-hidden="true" />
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
          </nav>
          <Link to="/auth" className="bwh-getstarted">
            Get started
          </Link>
        </header>

        <p className="bwh-badge">
          Works with{" "}
          <span className="mk" aria-hidden="true">
            ✦
          </span>
          <span className="mono">Claude Code</span>
        </p>

        <h1 className="bwh-h1">
          The AI builder
          <br />
          for people and AI agents.
          <br />
          Build together, live
        </h1>

        <Link to="/auth" className="bwh-cta">
          Start building
        </Link>

        <a className="bwh-studio" href="#live-studio" aria-label="Try the live studio below">
          <div className="bwh-studio-head">
            <span className="dot" aria-hidden="true">
              B
            </span>
            <div>
              <b>Black Whole studio</b>
              <small>pottery workshop example</small>
            </div>
            <span className="page">
              <em>Page:</em>Timetable
            </span>
          </div>
          <div className="bwh-studio-grid">
            <div className="bwh-studio-cell">
              <span className="lb">Starter project</span>
              <div className="nums">
                <span className="num">
                  <b>2</b>
                  <small>days</small>
                </span>
                <span className="num">
                  <b>4</b>
                  <small>classes</small>
                </span>
                <span className="num">
                  <b>3</b>
                  <small>web files</small>
                </span>
              </div>
            </div>
            <div className="bwh-studio-cell">
              <span className="lb">First Saturday class</span>
              <div className="big">10:00</div>
            </div>
          </div>
          <div className="bwh-studio-chat">
            <div className="bwh-msg">
              <div className="t">Workshop brief</div>
              <p>Show the weekend classes one day at a time.</p>
            </div>
            <div className="bwh-msg done">
              <p>Try the filter</p>
              <p>Choose Sunday to see Hand building and Firing day.</p>
              <p>Download your edited timetable to open it offline.</p>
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
 * Every brand item is its logo plus its name. The logos bob gently
 * (staggered delay per position, so the wave travels along the strip) and
 * lift with a soft glow on hover; the bob and the hover lift are on
 * different elements, so they never fight. The strip itself is decorative
 * and duplicated for the loop, so it stays aria-hidden like before — the
 * alt / aria-label on each logo is still in the DOM for the day that
 * changes, and for any tooling that reads the markup.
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
                  <BrandMark brand={w.brand} uid={`bws-love-${i}`} />
                </span>
                {w.t}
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
