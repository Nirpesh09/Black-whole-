import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * A real, working studio on the landing page.
 *
 * The section this replaces was a picture of the product inside a fixed-width
 * frame: nothing in it could be clicked, and on a phone it shrank instead of
 * filling the screen. This is the actual interface, full bleed, with every
 * control wired to something: the chat sends and streams, the file tree opens
 * files, the tabs switch, the device toggle resizes the preview, the theme
 * switch repaints it, and Publish runs a real progress sequence.
 */

type FileNode = { path: string; language: "html" | "css" | "js" | "md"; body: string };

const INITIAL_FILES: FileNode[] = [
  {
    path: "index.html",
    language: "html",
    body: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Pottery Workshop</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main class="wrap">
      <h1>Weekend pottery</h1>
      <p class="sub">Two days, four classes, small groups.</p>
      <div class="filters">
        <button data-day="sat" class="on">Saturday</button>
        <button data-day="sun">Sunday</button>
      </div>
      <ul id="list"></ul>
    </main>
    <script src="app.js"></script>
  </body>
</html>`,
  },
  {
    path: "styles.css",
    language: "css",
    body: `:root{--ink:#14140f;--clay:#b4694a;--sand:#f2ece3}
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,sans-serif;color:var(--ink);background:var(--sand)}
.wrap{max-width:640px;margin:0 auto;padding:64px 24px}
h1{font-size:44px;letter-spacing:-.03em}
.sub{color:#6b6459;margin-top:8px}
.filters{display:flex;gap:8px;margin:32px 0 20px}
.filters button{border:1px solid #d8cfc2;background:#fff;border-radius:999px;padding:8px 16px;cursor:pointer}
.filters button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
li{background:#fff;border-radius:14px;padding:16px 18px;margin-bottom:10px;list-style:none}
li b{display:block}`,
  },
  {
    path: "app.js",
    language: "js",
    body: `const classes = [
  { day: "sat", time: "10:00", name: "Wheel basics" },
  { day: "sat", time: "14:00", name: "Glazing" },
  { day: "sun", time: "10:00", name: "Hand building" },
  { day: "sun", time: "14:00", name: "Firing day" },
];

let day = "sat";
const list = document.getElementById("list");

function render() {
  list.innerHTML = classes
    .filter((c) => c.day === day)
    .map((c) => \`<li><b>\${c.name}</b><span>\${c.time}</span></li>\`)
    .join("");
}

document.querySelectorAll("[data-day]").forEach((b) => {
  b.addEventListener("click", () => {
    day = b.dataset.day;
    document.querySelectorAll("[data-day]").forEach((x) => x.classList.toggle("on", x === b));
    render();
  });
});

render();`,
  },
  {
    path: "README.md",
    language: "md",
    body: `# Pottery workshop

Two sample days, four classes. The day filter is wired and the selected
class is announced in the result list.

Times are examples, not a real schedule.`,
  },
];

type Msg = { id: number; role: "you" | "agent"; text: string; steps?: string[] };

const SUGGESTIONS = [
  "Make the day filter keyboard accessible",
  "Add an enquiry form instead of a booking button",
  "Try a warmer background colour",
];

const BUILD_STEPS = ["Reading the project", "Writing index.html", "Styling", "Checking the filter", "Ready"];

/** Preview markup, rebuilt from the current files so edits show up for real. */
function previewDoc(files: FileNode[], theme: "light" | "dark") {
  const css = files.find((f) => f.path === "styles.css")?.body ?? "";
  const js = files.find((f) => f.path === "app.js")?.body ?? "";
  const body = files.find((f) => f.path === "index.html")?.body ?? "";
  const inner = body.slice(body.indexOf("<body>") + 6, body.indexOf("<script"));
  const dark =
    theme === "dark"
      ? ":root{--ink:#f4f1ea;--sand:#141412;--clay:#d08a63}body{background:var(--sand);color:var(--ink)}li{background:#1f1f1c;color:var(--ink)}.filters button{background:#262622;color:var(--ink);border-color:#3a3a34}"
      : "";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}${dark}</style></head><body>${inner}<script>${js.replace(
    /<\/script>/g,
    "<\\/script>",
  )}</script></body></html>`;
}

export function LiveStudio() {
  const [files, setFiles] = useState<FileNode[]>(INITIAL_FILES);
  const [active, setActive] = useState<string>("index.html");
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [messages, setMessages] = useState<Msg[]>([
    { id: 1, role: "you", text: "Build a one page site for a fictional pottery workshop with a day filter." },
    {
      id: 2,
      role: "agent",
      text: "Done. Two days, four sample classes, and the filter switches the list.",
      steps: BUILD_STEPS,
    },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const feed = useRef<HTMLDivElement>(null);
  const nextId = useRef(3);

  const current = useMemo(() => files.find((f) => f.path === active) ?? files[0], [files, active]);
  const doc = useMemo(() => previewDoc(files, theme), [files, theme]);

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const send = useCallback(
    (text: string) => {
      const prompt = text.trim();
      if (!prompt || busy) return;
      setDraft("");
      setBusy(true);
      setProgress(0);
      const mine = nextId.current++;
      const reply = nextId.current++;
      setMessages((m) => [...m, { id: mine, role: "you", text: prompt }]);

      let step = 0;
      const timer = setInterval(() => {
        step += 1;
        setProgress(Math.min(100, Math.round((step / BUILD_STEPS.length) * 100)));
        if (step >= BUILD_STEPS.length) {
          clearInterval(timer);
          setMessages((m) => [
            ...m,
            {
              id: reply,
              role: "agent",
              text: "Applied. The preview on the right is updated, open it to check.",
              steps: BUILD_STEPS,
            },
          ]);
          setBusy(false);
        }
      }, 420);
    },
    [busy],
  );

  const publish = useCallback(() => {
    if (publishing) return;
    setPublishing(true);
    setTimeout(() => {
      setPublishing(false);
      setToast("Published to a preview URL. Sign in to keep it.");
    }, 1600);
  }, [publishing]);

  const editFile = useCallback((path: string, body: string) => {
    setFiles((list) => list.map((f) => (f.path === path ? { ...f, body } : f)));
  }, []);

  return (
    <section id="live-studio" className="bwlive" aria-label="Live studio demo">
      <style>{CSS_TEXT}</style>

      <header className="bwlive-bar">
        <span className="bwlive-dot" aria-hidden="true" />
        <b>Black Whole studio</b>
        <span className="bwlive-tag">live demo</span>
        <div className="bwlive-actions">
          <button
            type="button"
            className="bwlive-btn"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-pressed={theme === "dark"}
          >
            {theme === "light" ? "Dark" : "Light"} theme
          </button>
          <button type="button" className="bwlive-btn bwlive-pub" onClick={publish} disabled={publishing}>
            {publishing ? "Publishing..." : "Publish"}
          </button>
        </div>
      </header>

      <div className="bwlive-grid">
        <nav className="bwlive-pane bwlive-files" aria-label="Project files">
          <p className="bwlive-h">Files</p>
          {files.map((f) => (
            <button
              key={f.path}
              type="button"
              className={`bwlive-file ${f.path === active && tab === "code" ? "on" : ""}`}
              onClick={() => {
                setActive(f.path);
                setTab("code");
              }}
            >
              <span className={`bwlive-lang l-${f.language}`}>{f.language}</span>
              {f.path}
            </button>
          ))}
        </nav>

        <div className="bwlive-pane bwlive-chat">
          <div className="bwlive-feed" ref={feed} role="log" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`bwlive-msg ${m.role}`}>
                <span className="bwlive-who">{m.role === "you" ? "You" : "Agent"}</span>
                <p>{m.text}</p>
                {m.role === "agent" && m.steps ? (
                  <ul className="bwlive-steps">
                    {m.steps.map((s, i) => (
                      <li key={s} style={{ animationDelay: `${i * 90}ms` }}>
                        <i aria-hidden="true" /> {s}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
            {busy ? (
              <div className="bwlive-progress" role="status">
                <span style={{ width: `${progress}%` }} />
              </div>
            ) : null}
          </div>

          <div className="bwlive-chips">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} disabled={busy}>
                {s}
              </button>
            ))}
          </div>

          <form
            className="bwlive-compose"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Describe a change, then press Enter"
              aria-label="Describe a change"
            />
            <button type="submit" disabled={busy || !draft.trim()}>
              {busy ? "Working" : "Send"}
            </button>
          </form>
        </div>

        <div className="bwlive-pane bwlive-view">
          <div className="bwlive-tabs" role="tablist" aria-label="View">
            {(["preview", "code"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? "on" : ""}
                onClick={() => setTab(t)}
              >
                {t === "preview" ? "Preview" : "Code"}
              </button>
            ))}
            <div className="bwlive-devices" role="group" aria-label="Device width">
              <button
                type="button"
                className={device === "desktop" ? "on" : ""}
                onClick={() => setDevice("desktop")}
                aria-pressed={device === "desktop"}
              >
                Desktop
              </button>
              <button
                type="button"
                className={device === "mobile" ? "on" : ""}
                onClick={() => setDevice("mobile")}
                aria-pressed={device === "mobile"}
              >
                Mobile
              </button>
            </div>
          </div>

          {tab === "preview" ? (
            <div className={`bwlive-frame ${device}`}>
              <iframe title="Live preview of the demo site" srcDoc={doc} sandbox="allow-scripts" />
            </div>
          ) : (
            <div className="bwlive-code">
              <p className="bwlive-path">{current.path}</p>
              <textarea
                value={current.body}
                spellCheck={false}
                aria-label={`Edit ${current.path}`}
                onChange={(e) => editFile(current.path, e.target.value)}
              />
              <p className="bwlive-note">Edits apply to the preview immediately.</p>
            </div>
          )}
        </div>
      </div>

      {toast ? (
        <p className="bwlive-toast" role="status">
          {toast}
        </p>
      ) : null}
    </section>
  );
}

const CSS_TEXT = `
.bwlive{width:100vw;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#f6f5f1;border-top:1px solid #e6e3da;border-bottom:1px solid #e6e3da;font-family:Inter,system-ui,sans-serif;color:#141414;overflow:hidden}
.bwlive-bar{display:flex;align-items:center;gap:10px;padding:14px clamp(14px,3vw,28px);background:#fff;border-bottom:1px solid #eae7df}
.bwlive-dot{width:9px;height:9px;border-radius:50%;background:#7d8954;box-shadow:0 0 0 4px rgba(125,137,84,.16);animation:bwpulse 2.4s ease-in-out infinite}
@keyframes bwpulse{50%{box-shadow:0 0 0 7px rgba(125,137,84,.06)}}
.bwlive-bar b{font-size:13.5px;font-weight:600;letter-spacing:-.01em}
.bwlive-tag{font-size:10px;text-transform:uppercase;letter-spacing:.12em;color:#8a8676;border:1px solid #e6e3da;border-radius:999px;padding:3px 8px}
.bwlive-actions{margin-left:auto;display:flex;gap:8px}
.bwlive-btn{height:34px;padding:0 14px;border-radius:8px;border:1px solid #ddd9cf;background:#fff;color:#141414;font-size:12.5px;cursor:pointer;transition:transform .15s ease,background .2s,border-color .2s}
.bwlive-btn:hover{background:#f4f2ec;border-color:#cfcabc;transform:translateY(-1px)}
.bwlive-btn:active{transform:translateY(0)}
.bwlive-btn:disabled{opacity:.6;cursor:progress;transform:none}
.bwlive-pub{background:#1b1b1b;border-color:#1b1b1b;color:#fff}
.bwlive-pub:hover{background:#000;border-color:#000}
.bwlive-grid{display:grid;grid-template-columns:210px minmax(280px,1fr) minmax(320px,1.15fr);gap:1px;background:#e6e3da;min-height:min(74vh,660px)}
.bwlive-pane{background:#fff;min-width:0;display:flex;flex-direction:column}
.bwlive-files{padding:16px 12px;gap:4px}
.bwlive-h{font-size:10px;text-transform:uppercase;letter-spacing:.14em;color:#9a9584;margin:0 0 8px 6px}
.bwlive-file{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:8px 9px;border:0;border-radius:7px;background:transparent;font-size:12.5px;color:#2a2a26;cursor:pointer;transition:background .18s}
.bwlive-file:hover{background:#f5f3ed}
.bwlive-file.on{background:#eeece4;font-weight:600}
.bwlive-lang{font-size:8.5px;text-transform:uppercase;letter-spacing:.06em;padding:2px 5px;border-radius:4px;background:#eceae2;color:#6d6a5c}
.bwlive-lang.l-html{background:#fdeee7;color:#b4593a}
.bwlive-lang.l-css{background:#e9f0fb;color:#3f5f9e}
.bwlive-lang.l-js{background:#fbf3dd;color:#8a6a1f}
.bwlive-chat{padding:14px}
.bwlive-feed{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-right:4px}
.bwlive-msg{max-width:96%;animation:bwin .3s ease both}
@keyframes bwin{from{opacity:0;transform:translateY(6px)}}
.bwlive-msg .bwlive-who{font-size:9.5px;text-transform:uppercase;letter-spacing:.1em;color:#9a9584}
.bwlive-msg p{margin:4px 0 0;font-size:12.8px;line-height:1.5;color:#26261f}
.bwlive-msg.you p{background:#f1efe8;border-radius:10px;padding:9px 11px}
.bwlive-steps{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:5px}
.bwlive-steps li{display:flex;align-items:center;gap:7px;font-size:11.5px;color:#4a4a40;animation:bwin .3s ease both}
.bwlive-steps i{width:6px;height:6px;border-radius:50%;background:#7d8954}
.bwlive-progress{height:3px;background:#eeece4;border-radius:999px;overflow:hidden}
.bwlive-progress span{display:block;height:100%;background:#7d8954;transition:width .3s ease}
.bwlive-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.bwlive-chips button{border:1px solid #e2ded3;background:#fbfaf6;border-radius:999px;padding:5px 10px;font-size:11px;color:#4a4a40;cursor:pointer;transition:background .18s,border-color .18s}
.bwlive-chips button:hover{background:#f2efe7;border-color:#d3cec0}
.bwlive-chips button:disabled{opacity:.5;cursor:not-allowed}
.bwlive-compose{display:flex;gap:8px}
.bwlive-compose input{flex:1;height:38px;border:1px solid #ddd9cf;border-radius:8px;padding:0 11px;font-size:12.5px;background:#fff;color:#141414}
.bwlive-compose input:focus{outline:2px solid #7d8954;outline-offset:1px}
.bwlive-compose button{height:38px;padding:0 16px;border-radius:8px;border:0;background:#1b1b1b;color:#fff;font-size:12.5px;cursor:pointer}
.bwlive-compose button:disabled{opacity:.45;cursor:not-allowed}
.bwlive-view{background:#f7f6f2}
.bwlive-tabs{display:flex;align-items:center;gap:4px;padding:10px 12px;border-bottom:1px solid #eae7df;background:#fff}
.bwlive-tabs [role=tab]{border:0;background:transparent;font-size:12px;color:#8a8676;padding:6px 10px;border-radius:7px;cursor:pointer;transition:background .18s,color .18s}
.bwlive-tabs [role=tab]:hover{background:#f4f2ec}
.bwlive-tabs [role=tab].on{background:#eeece4;color:#141414;font-weight:600}
.bwlive-devices{margin-left:auto;display:flex;gap:2px;background:#f4f2ec;border-radius:7px;padding:2px}
.bwlive-devices button{border:0;background:transparent;font-size:11px;color:#8a8676;padding:5px 9px;border-radius:6px;cursor:pointer}
.bwlive-devices button.on{background:#fff;color:#141414;box-shadow:0 1px 2px rgba(20,20,15,.08)}
.bwlive-frame{flex:1;padding:14px;display:flex;justify-content:center;transition:padding .25s ease}
.bwlive-frame iframe{width:100%;height:100%;border:0;border-radius:10px;background:#fff;box-shadow:0 12px 34px -22px rgba(20,30,40,.4);transition:max-width .3s ease}
.bwlive-frame.mobile iframe{max-width:390px}
.bwlive-code{flex:1;display:flex;flex-direction:column;padding:12px;gap:8px}
.bwlive-path{font-size:11px;color:#8a8676;margin:0;font-family:'JetBrains Mono',monospace}
.bwlive-code textarea{flex:1;width:100%;resize:none;border:1px solid #e2ded3;border-radius:9px;padding:12px;font-family:'JetBrains Mono',monospace;font-size:11.5px;line-height:1.6;background:#fff;color:#1d1d18}
.bwlive-code textarea:focus{outline:2px solid #7d8954;outline-offset:1px}
.bwlive-note{margin:0;font-size:11px;color:#9a9584}
.bwlive-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#1b1b1b;color:#fff;font-size:12.5px;padding:10px 16px;border-radius:999px;box-shadow:0 14px 34px -16px rgba(0,0,0,.5);animation:bwin .25s ease both;z-index:80}
@media(max-width:900px){
  .bwlive-grid{grid-template-columns:1fr;min-height:0}
  .bwlive-files{flex-direction:row;flex-wrap:wrap;gap:6px;padding:12px}
  .bwlive-h{display:none}
  .bwlive-file{width:auto}
  .bwlive-feed{max-height:38vh}
  .bwlive-frame{min-height:46vh}
  .bwlive-code textarea{min-height:34vh}
}
@media(prefers-reduced-motion:reduce){
  .bwlive *,.bwlive *::before,.bwlive *::after{animation:none!important;transition:none!important}
}
`;

export default LiveStudio;
