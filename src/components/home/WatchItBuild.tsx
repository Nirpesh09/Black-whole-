import { useQuietEffects } from "@/components/global/useQuietEffects";
import { useEffect, useState } from "react";

/**
 * "Watch it build" — the section directly below the hero, before the live
 * studio. The user said the page below the hero looks small and empty, so
 * this is the big, alive thing that fills it: a prompt bar that types its
 * own sample prompt, and a browser-style preview window that builds itself
 * in animated steps — skeleton shimmer, then the headline, then the photo
 * block, then the button — on a loop, followed by three feature cards.
 *
 * Pure CSS/React, no external images: the photo block is a CSS gradient.
 * No invented statistics anywhere — the feature cards are one line each.
 * Reduced-motion users get the finished state statically (full prompt,
 * complete preview, no shimmer). The animated parts are aria-hidden; the
 * section and the browser carry static accessible labels instead.
 */

const PROMPT = "Build me a landing page for a coffee shop…";

// Phase timeline: 0 = typing the prompt, 1 = skeleton shimmer,
// 2 = headline appears, 3 = photo block appears, 4 = button appears,
// 5 = done (Live badge), then the loop resets.
const PHASE_MS = [0, 1300, 1300, 1300, 1300, 2400];

const FEATURES = [
  {
    t: "No code needed",
    d: "Describe it in plain words; the agent writes the code.",
  },
  {
    t: "Live in seconds",
    d: "Your site builds and publishes while you watch.",
  },
  {
    t: "Edit with words",
    d: "Say what to change and the agent updates it live.",
  },
];

const CSS = `
.wib{background:#fdfdfd;color:#141414;font-family:Inter,system-ui,sans-serif;padding:88px 24px 96px;letter-spacing:-.01em;-webkit-font-smoothing:antialiased}
.wib *{box-sizing:border-box}
.wib-inner{max-width:880px;margin:0 auto;text-align:center}
.wib-eyebrow{font-family:'JetBrains Mono',monospace;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#627e4a}
.wib h2{font-family:Newsreader,'Times New Roman',serif;font-variation-settings:'opsz' 72;font-weight:450;letter-spacing:-.04em;font-size:clamp(34px,5vw,54px);line-height:1.05;margin:16px 0 0}
.wib-sub{color:#3c3c3c;font-size:15px;line-height:1.55;margin:14px auto 0;max-width:520px}
.wib-prompt{margin:36px auto 0;max-width:640px;display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #ececec;border-radius:12px;padding:16px 18px;text-align:left;font-size:15px;box-shadow:0 8px 24px rgba(10,20,30,.06)}
.wib-prompt .arr{color:#d97757;font-weight:600;flex:none}
.wib-prompt .txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wib-prompt .caret{display:inline-block;width:2px;height:1.1em;background:#141414;vertical-align:-0.15em;animation:wib-blink 1s step-end infinite}
@keyframes wib-blink{50%{opacity:0}}
.wib-browser{margin:28px auto 0;max-width:860px;background:#fff;border:1px solid #ececec;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(10,20,30,.12);text-align:left}
.wib-chrome{display:flex;align-items:center;gap:12px;padding:12px 16px;background:#f6f6f1;border-bottom:1px solid #ececec}
.wib-dots{display:flex;gap:6px;flex:none}
.wib-dots i{width:10px;height:10px;border-radius:50%;background:#d8d8d2}
.wib-url{flex:1;min-width:0;font-family:'JetBrains Mono',monospace;font-size:12px;color:#6b6b6b;background:#fff;border:1px solid #ececec;border-radius:6px;padding:5px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wib-state{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#9a9a9a;flex:none}
.wib-state.live{color:#1d7a3a}
.wib-page{padding:36px 32px 40px;min-height:400px}
.wib-idle{color:#9a9a9a;font-size:14px;line-height:1.6;text-align:center;padding:120px 0}
.wib-h{font-family:Newsreader,'Times New Roman',serif;font-weight:450;letter-spacing:-.04em;font-size:clamp(32px,5vw,48px);line-height:1.05;margin:0}
.wib-psub{color:#6b6b6b;font-size:15px;margin:12px 0 0}
.wib-img{margin-top:24px;height:150px;border-radius:12px;background:linear-gradient(120deg,#e8b04b,#c96f2e 45%,#7a4a21);display:flex;align-items:flex-end;padding:16px}
.wib-img span{color:#fff;font-size:13px;font-weight:600}
.wib-btn{display:inline-block;margin-top:24px;background:#1e1e1e;color:#fff;border-radius:9px;padding:13px 24px;font-size:14px;font-weight:600}
.wib-sk{border-radius:8px;background:linear-gradient(90deg,#ededed 25%,#f8f8f8 50%,#ededed 75%);background-size:200% 100%;animation:wib-shimmer 1.2s linear infinite}
.wib-sk-h{height:52px;width:72%}
.wib-sk-sub{height:16px;width:48%;margin-top:12px}
.wib-sk-img{height:150px;margin-top:24px}
.wib-sk-btn{height:46px;width:150px;margin-top:24px}
@keyframes wib-shimmer{to{background-position:-200% 0}}
.wib-cards{display:grid;gap:16px;margin-top:28px;text-align:left}
@media(min-width:700px){.wib-cards{grid-template-columns:repeat(3,1fr)}}
.wib-card{background:#fff;border:1px solid #ececec;border-radius:14px;padding:22px}
.wib-card b{font-size:16px}
.wib-card p{color:#3c3c3c;font-size:14px;line-height:1.55;margin:8px 0 0}
@media(max-width:640px){.wib{padding:64px 16px 72px}.wib-page{padding:28px 20px 32px;min-height:480px}.wib-prompt{font-size:14px}}
@media(prefers-reduced-motion:reduce){.wib-prompt .caret{animation:none}.wib-sk{animation:none}}
`;

export function WatchItBuild() {
  const quiet = useQuietEffects();
  const [phase, setPhase] = useState(0);
  const [promptLen, setPromptLen] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (quiet) {
      setPhase(5);
      setPromptLen(PROMPT.length);
      return;
    }
    setPhase(0);
    setPromptLen(0);
    let alive = true;
    let timer = 0;
    let len = 0;
    let ph = 0;
    const advance = () => {
      if (!alive) return;
      if (ph === 0) {
        len += 1;
        setPromptLen(len);
        if (len >= PROMPT.length) {
          ph = 1;
          setPhase(1);
          timer = window.setTimeout(advance, PHASE_MS[1]);
        } else {
          timer = window.setTimeout(advance, 45);
        }
      } else if (ph < 5) {
        ph += 1;
        setPhase(ph);
        timer = window.setTimeout(advance, PHASE_MS[ph]);
      } else {
        ph = 0;
        len = 0;
        setPhase(0);
        setPromptLen(0);
        timer = window.setTimeout(advance, 700);
      }
    };
    timer = window.setTimeout(advance, 500);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [quiet]);

  return (
    <section id="watch-build" className="wib" aria-label="Watch it build">
      <style>{CSS}</style>
      <div className="wib-inner">
        <p className="wib-eyebrow">Watch it build</p>
        <h2>Type a sentence. Watch a website appear.</h2>
        <p className="wib-sub">
          No mockups, no waiting room — the agent builds the real thing while you watch every step.
        </p>

        <div className="wib-prompt" aria-label={`Sample prompt: ${PROMPT}`}>
          <span className="arr" aria-hidden="true">
            ›
          </span>
          <span className="txt" aria-hidden="true">
            {PROMPT.slice(0, promptLen)}
            <span className="caret" aria-hidden="true" />
          </span>
        </div>

        <div
          className="wib-browser"
          aria-label="Preview: Brew and Bean coffee shop landing page with headline, photo and booking button"
        >
          <div className="wib-chrome" aria-hidden="true">
            <span className="wib-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="wib-url">blackwhole.online/preview/coffee-shop</span>
            <span className={phase >= 5 ? "wib-state live" : "wib-state"}>
              {phase === 0 ? "" : phase < 5 ? "Building…" : "Live"}
            </span>
          </div>
          <div className="wib-page" aria-hidden="true">
            {phase === 0 ? (
              <p className="wib-idle">
                Your site builds itself here —
                <br />
                type a prompt and watch.
              </p>
            ) : (
              <>
                {phase === 1 ? (
                  <>
                    <div className="wib-sk wib-sk-h" />
                    <div className="wib-sk wib-sk-sub" />
                  </>
                ) : (
                  <>
                    <h3 className="wib-h">Brew &amp; Bean</h3>
                    <p className="wib-psub">Small-batch coffee, baked fresh every morning.</p>
                  </>
                )}
                {phase <= 2 ? (
                  <div className="wib-sk wib-sk-img" />
                ) : (
                  <div className="wib-img">
                    <span>Freshly brewed — see the menu</span>
                  </div>
                )}
                {phase <= 3 ? (
                  <div className="wib-sk wib-sk-btn" />
                ) : (
                  <span className="wib-btn">Book a table</span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="wib-cards">
          {FEATURES.map((f) => (
            <div key={f.t} className="wib-card">
              <b>{f.t}</b>
              <p>{f.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default WatchItBuild;
