import { useId, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Star,
  ChevronDown,
  ChevronLeft,
  CirclePlay,
  CodeXml,
  Compass,
  Ellipsis,
  FolderClosed,
  Gamepad2,
  Globe,
  House,
  LayoutGrid,
  LayoutTemplate,
  List,
  LoaderCircle,
  LogOut,
  Menu,
  Monitor,
  Orbit,
  PanelsTopLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Settings2,
  Smartphone,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { Space } from "./Space";
import "./studio.css";

const samples = [
  {
    name: "Design portfolio",
    brand: "Forma®",
    text: "Design a portfolio for Forma, an independent architecture studio. Lead with a full-screen project gallery, then show selected work, studio history and a contact form.",
    icon: PanelsTopLeft,
  },
  {
    name: "Travel website",
    brand: "Summit.",
    text: "Build a mountain travel journal called Summit. Add an interactive trail search, editorial photo stories and a trip planner with saved destinations.",
    icon: Compass,
  },
  {
    name: "Finance app",
    brand: "Flux",
    text: "Build a responsive expense tracker called Flux with a monthly spending chart, editable categories, transaction search and CSV export.",
    icon: Zap,
  },
];
const formats = [
  ["Website", Globe],
  ["Web app", CodeXml],
  ["Mobile app", Smartphone],
  ["Landing page", PanelsTopLeft],
  ["Windows OS", Monitor],
  ["Android OS", Smartphone],
] as const;
export type Format = (typeof formats)[number][0];
export type Project = {
  id: string;
  name: string;
  published: boolean | null;
  updated_at: string;
  prompt: string;
};
type Props = {
  name: string;
  session: string;
  projects: Project[];
  loading?: boolean;
  error?: boolean;
  retry: () => void;
  pending?: () => string | null;
  create: (prompt: string, format: Format) => Promise<void>;
  open: (id: string) => void;
  edit: (id: string, name: string | null) => Promise<void>;
  signOut: () => Promise<void>;
};
const pages = ["Home", "My projects", "Starred"] as const;
type Page = (typeof pages)[number];
const chapters = [
  [
    "Welcome to",
    "Black Whole",
    "Describe a website or app in your own words. Black Whole turns your idea into a project you can open and edit.",
  ],
  [
    "Meet your",
    "Normal Agent",
    "Ask for a first draft or a small change. Watch the agent write files and run checks. Open any step to see the details.",
  ],
  [
    "From draft to",
    "live site",
    "Review the preview on desktop and mobile. Ask for changes in chat, then publish when you’re ready.",
  ],
];
function Mark() {
  return (
    <span className="ob-brand">
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <g transform="rotate(-31 18 18)" stroke="currentColor">
          <circle cx="18" cy="18" r="11" strokeWidth="3.5" />
          <ellipse cx="18" cy="18" rx="18" ry="5.7" strokeWidth="1.7" />
          <path d="M1 18h34" strokeWidth="2" />
        </g>
      </svg>
      Black Whole
    </span>
  );
}
function Cover({ i, brand }: { i: number; brand: string }) {
  const gradient = useId();
  return (
    <span className={"ob-cover art" + i} aria-hidden="true">
      {i === 0 ? (
        <svg viewBox="0 0 320 150" preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradient}>
              <stop stopColor="#fffdf6" />
              <stop offset=".33" stopColor="#dfd7ca" />
              <stop offset=".66" stopColor="#9f9485" />
              <stop offset="1" stopColor="#675c50" />
            </linearGradient>
          </defs>
          {[0, 1, 2].map((n) => (
            <rect
              key={n}
              transform={`translate(${196 + n * 48},${-18 + n * 20}) rotate(36)`}
              width="122"
              height="280"
              rx="61"
              fill={`url(#${gradient})`}
            />
          ))}
        </svg>
      ) : i === 1 ? (
        <svg viewBox="0 0 320 150" preserveAspectRatio="none">
          <circle cx="230" cy="58" r="28" fill="#fff5c9" />
          {[0, 1, 2, 3].map((n) => (
            <path
              key={n}
              transform={`translate(${n % 2 ? 320 : 0},${n * 18}) scale(${n % 2 ? -1 : 1} 1)`}
              fill={["#b18373", "#896358", "#493943", "#201f2b"][n]}
              d="M0 46L17 58 27 56 45 68 56 62 76 78 105 68 122 74 139 67 148 68 156 60 163 62 176 52 188 67 210 76 252 58 269 61 300 32 320 42V160H0Z"
            />
          ))}
        </svg>
      ) : (
        <svg viewBox="0 0 320 150" preserveAspectRatio="none">
          {Array.from({ length: 26 }, (_, n) => (
            <path
              key={n}
              stroke={n % 4 ? "#96ffe9" : "#eefffa"}
              strokeWidth=".8"
              opacity={0.95 - n * 0.031}
              fill="none"
              d={`M-10 ${130 + n * 2} C80 ${40 + n * 7} 115 ${202 - n * 4} 199 ${75 + n * 3} S260 ${90 + n * 2} 340 ${18 + n * 2}`}
            />
          ))}
        </svg>
      )}
      <b>{brand}</b>
    </span>
  );
}
function Tour({
  finish,
  paused,
  toggle,
}: {
  finish: () => void;
  paused: boolean;
  toggle: () => void;
}) {
  const [step, setStep] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [step]);
  return (
    <div className="ob-tour">
      <header>
        <Mark />
        <button onClick={toggle} aria-label={paused ? "Play motion" : "Pause motion"}>
          {paused ? <Play /> : <Pause />}
        </button>
        <button onClick={finish}>
          Skip intro <ArrowRight />
        </button>
      </header>
      <main key={step} className={"ob-story scene" + step}>
        <div className="ob-visual">
          {step === 0 ? (
            <Space still={paused} />
          ) : step === 1 ? (
            <Space core still={paused} />
          ) : (
            <div className="ob-model">
              <div>
                <i />
                <i />
                <i />
                <Cover i={1} brand="Summit." />
              </div>
              <div>
                <i />
                <Cover i={1} brand="Summit." />
              </div>
            </div>
          )}
        </div>
        <div className="ob-script">
          <h1 ref={title} tabIndex={-1}>
            {chapters[step][0]} <em>{chapters[step][1]}</em>
          </h1>
          <p>{chapters[step][2]}</p>
          <div className="ob-next">
            {step > 0 && (
              <button aria-label="Previous step" onClick={() => setStep(step - 1)}>
                <ChevronLeft />
              </button>
            )}
            <button
              className="ob-primary"
              onClick={() => (step === 2 ? finish() : setStep(step + 1))}
            >
              {step === 2 ? "Open dashboard" : "Continue"}
              <ArrowRight />
            </button>
          </div>
          <div className="ob-dots">
            {chapters.map(([label, accent], i) => (
              <button
                key={label}
                aria-label={label + " " + accent}
                aria-current={i === step ? "step" : undefined}
                onClick={() => setStep(i)}
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage is optional. */
  }
}
export function Studio({
  name,
  session,
  projects,
  loading,
  error,
  retry,
  create,
  edit,
  open,
  signOut,
  pending,
}: Props) {
  const tourKey = "bw.introduction.1";
  const [tour, setTour] = useState(() => read(tourKey) !== session);
  const [paused, setPaused] = useState(() => read("bw.pause") === "1");
  const [page, setPage] = useState<Page>("Home");
  const [drawer, setDrawer] = useState(false);
  const [format, setFormat] = useState<Format>("Website");
  const [prompt, setPrompt] = useState("");
  const [list, setList] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [action, setAction] = useState<{ project: Project; remove: boolean } | null>(null);
  const [menu, setMenu] = useState("");
  const [starred, setStarred] = useState(
    () => read("bw.favorites." + session.split("|")[0])?.split(",") ?? [],
  );
  const input = useRef<HTMLTextAreaElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const FormatIcon = formats.find((f) => f[0] === format)![1];
  function toggle() {
    write("bw.pause", paused ? "0" : "1");
    setPaused(!paused);
  }
  function go(p: Page, focus = false) {
    setPage(p);
    setDrawer(false);
    setMenu("");
    setQuery("");
    setMessage("");
    window.scrollTo({ top: 0 });
    if (focus) requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    if (tour) return;
    const text = pending?.();
    if (text) setPrompt(text);
  }, [pending, tour]);
  useEffect(() => {
    function dismiss(e: MouseEvent) {
      if (!(e.target as Element).closest(".ob-pop")) setMenu("");
    }
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenu("");
        setDrawer(false);
      }
      if (
        !tour &&
        !dialog.current?.open &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        go("My projects");
        requestAnimationFrame(() => search.current?.focus());
      }
    }
    document.addEventListener("click", dismiss);
    window.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("click", dismiss);
      window.removeEventListener("keydown", keys);
    };
  }, [tour]);
  useEffect(() => {
    if (action) dialog.current?.showModal();
  }, [action]);
  function star(id: string) {
    const ids = starred.includes(id) ? starred.filter((x) => x !== id) : [...starred, id];
    setStarred(ids);
    write("bw.favorites." + session.split("|")[0], ids.join(","));
  }
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (prompt.trim()) void run(() => create(prompt.trim(), format));
    else input.current?.focus();
  }
  function sample(i: number) {
    go("Home", true);
    setFormat(i === 2 ? "Web app" : "Website");
    setPrompt(samples[i].text);
  }
  const matches = projects.filter(
    (p) =>
      (page !== "Starred" || starred.includes(p.id)) &&
      p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const shown = page === "Home" ? matches.slice(0, 6) : matches;
  const starters = !loading && !error && projects.length === 0 && page === "Home";
  const feedback = message && (
    <p className="ob-error" role="alert">
      {message}
    </p>
  );
  return (
    <div className="ob" data-paused={paused}>
      {tour ? (
        <Tour
          paused={paused}
          toggle={toggle}
          finish={() => {
            write(tourKey, session);
            setTour(false);
            go("Home");
          }}
        />
      ) : (
        <>
          <div className="ob-mobile">
            <button onClick={() => setDrawer(true)} aria-label="Open navigation">
              <Menu />
            </button>
            <Mark />
            <button onClick={toggle} aria-label={paused ? "Play motion" : "Pause motion"}>
              {paused ? <Play /> : <Pause />}
            </button>
          </div>
          {drawer && (
            <button
              className="ob-scrim"
              aria-label="Close navigation"
              onClick={() => setDrawer(false)}
            />
          )}
          <aside data-open={drawer}>
            <div className="ob-top">
              <Mark />
              <button onClick={() => setDrawer(false)} aria-label="Close menu">
                <X />
              </button>
            </div>
            <button className="ob-new" onClick={() => go("Home", true)}>
              <Plus /> New project
            </button>
            <nav>
              {pages.map((p, i) => {
                const Icon = [House, FolderClosed, Star][i];
                return (
                  <button
                    key={p}
                    aria-current={page === p ? "page" : undefined}
                    onClick={() => go(p)}
                  >
                    <Icon />
                    {p}
                  </button>
                );
              })}
              <a href="/projects">
                <LayoutTemplate />
                Templates
              </a>
              <h3>Agents</h3>
              <button onClick={() => go("Home", true)}>
                <Orbit />
                Normal Agent
              </button>
              <a href="/agent">
                <Sparkles />
                Superagent
                <ArrowUpRight />
              </a>
              <a href="/agent/games">
                <Gamepad2 />
                Game Agent
                <ArrowUpRight />
              </a>
            </nav>
            <div className="ob-bottom">
              <button
                onClick={() => {
                  window.scrollTo(0, 0);
                  setDrawer(false);
                  setTour(true);
                }}
              >
                <CirclePlay />
                Replay intro
              </button>
              <a href="/settings">
                <Settings2 />
                Settings
              </a>
              <div className="ob-user">
                <a href="/profile">
                  <span>{name.slice(0, 1).toUpperCase()}</span>
                  <b>{name}</b>
                </a>
                <button
                  disabled={busy}
                  onClick={() => void run(signOut)}
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut />
                </button>
              </div>
            </div>
          </aside>
          <main className="ob-main">
            <div className="ob-bar">
              <button
                onClick={() => {
                  go("My projects");
                  requestAnimationFrame(() => search.current?.focus());
                }}
              >
                <Search /> Search projects <kbd>⌘ K</kbd>
              </button>
              <button
                onClick={toggle}
                title={paused ? "Play motion" : "Pause motion"}
                aria-label={paused ? "Play motion" : "Pause motion"}
              >
                {paused ? <Play /> : <Pause />}
              </button>
            </div>
            {page === "Home" && (
              <section className="ob-hero">
                <Space still={paused} />
                <h1>
                  What will you <em>build?</em>
                </h1>
                <form onSubmit={submit} className="ob-compose">
                  <textarea
                    ref={input}
                    value={prompt}
                    disabled={busy}
                    maxLength={4000}
                    aria-label="Project description"
                    placeholder="Describe a website or app you want to build…"
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing &&
                        (!matchMedia("(pointer: coarse)").matches || e.ctrlKey || e.metaKey)
                      )
                        submit(e);
                    }}
                  />
                  <div className="ob-tools">
                    <div className="ob-pop">
                      <button
                        type="button"
                        aria-expanded={menu === "agent"}
                        onClick={() => setMenu(menu === "agent" ? "" : "agent")}
                      >
                        <Orbit />
                        Normal Agent
                        <ChevronDown />
                      </button>
                      {menu === "agent" && (
                        <div className="ob-menu">
                          <button type="button" onClick={() => setMenu("")}>
                            <Orbit />
                            Normal Agent
                          </button>
                          <a href="/agent">
                            <Sparkles />
                            Open Superagent
                          </a>
                          <a href="/agent/games">
                            <Gamepad2 />
                            Open Game Agent
                          </a>
                        </div>
                      )}
                    </div>
                    <div className="ob-pop">
                      <button
                        type="button"
                        aria-expanded={menu === "format"}
                        onClick={() => setMenu(menu === "format" ? "" : "format")}
                      >
                        <FormatIcon />
                        {format}
                        <ChevronDown />
                      </button>
                      {menu === "format" && (
                        <div className="ob-menu">
                          {formats.map(([f, Icon]) => (
                            <button
                              type="button"
                              key={f}
                              onClick={() => {
                                setFormat(f);
                                setMenu("");
                                input.current?.focus();
                              }}
                            >
                              <Icon />
                              {f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button className="ob-send" disabled={busy} aria-label="Start building">
                      {busy ? <LoaderCircle /> : <ArrowUp />}
                    </button>
                  </div>
                </form>
                <div className="ob-chips">
                  {samples.map(({ name, icon: Icon }, i) => (
                    <button key={name} onClick={() => sample(i)}>
                      <Icon />
                      {name}
                    </button>
                  ))}
                </div>
              </section>
            )}
            {!action && feedback}
            <section className="ob-projects">
              <header>
                <h2>
                  {page === "Home" ? (starters ? "Start with an idea" : "Recent projects") : page}
                </h2>
                {page === "Home" && !starters && projects.length > 0 && (
                  <button onClick={() => go("My projects")}>
                    View all <ArrowRight />
                  </button>
                )}
                {page !== "Home" && (
                  <label>
                    <Search />
                    <input
                      ref={search}
                      aria-label="Filter projects"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search projects"
                    />
                  </label>
                )}
                {!starters && projects.length > 0 && (
                  <div className="ob-switch">
                    <button
                      aria-label="Grid view"
                      aria-pressed={!list}
                      onClick={() => setList(false)}
                    >
                      <LayoutGrid />
                    </button>
                    <button
                      aria-label="List view"
                      aria-pressed={list}
                      onClick={() => setList(true)}
                    >
                      <List />
                    </button>
                  </div>
                )}
              </header>
              {loading ? (
                <p role="status">Loading projects…</p>
              ) : error ? (
                <button onClick={retry}>
                  Couldn’t load projects. Try again <ArrowRight />
                </button>
              ) : (
                <div className="ob-cards" data-list={list && !starters}>
                  {starters
                    ? samples.map(({ name, brand }, i) => (
                        <button className="ob-card" key={brand} onClick={() => sample(i)}>
                          <Cover i={i} brand={brand} />
                          <span>
                            {name}
                            <ArrowUpRight />
                          </span>
                        </button>
                      ))
                    : shown.map((p, i) => (
                        <article className="ob-card" key={p.id}>
                          <button className="ob-open" onClick={() => open(p.id)}>
                            <Cover i={i % 3} brand={p.name} />
                            <span>
                              <b>{p.name}</b>
                              <small>
                                {p.published ? "Published" : "Draft"} ·{" "}
                                {new Date(p.updated_at).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </small>
                            </span>
                          </button>
                          <div className="ob-pop">
                            <button
                              aria-label={"Actions for " + p.name}
                              aria-expanded={menu === p.id}
                              onClick={() => setMenu(menu === p.id ? "" : p.id)}
                            >
                              <Ellipsis />
                            </button>
                            {menu === p.id && (
                              <div className="ob-menu">
                                <button
                                  onClick={() => {
                                    star(p.id);
                                    setMenu("");
                                  }}
                                >
                                  <Star />
                                  {starred.includes(p.id) ? "Unstar" : "Star project"}
                                </button>
                                <button
                                  onClick={() => {
                                    setMessage("");
                                    setAction({ project: p, remove: false });
                                    setMenu("");
                                  }}
                                >
                                  <Pencil />
                                  Rename
                                </button>
                                <a href={"/workspace/" + encodeURIComponent(p.id) + "/settings"}>
                                  <Settings2 />
                                  Settings
                                </a>
                                <button
                                  onClick={() => {
                                    setMessage("");
                                    setAction({ project: p, remove: true });
                                    setMenu("");
                                  }}
                                >
                                  <Trash2 />
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                </div>
              )}
              {!error && !loading && !starters && !shown.length && (
                <p>
                  {query
                    ? "No matching projects."
                    : page === "Starred"
                      ? "Star a project from its menu to find it here."
                      : "Create a project to see it here."}
                </p>
              )}
            </section>
          </main>
          {action && (
            <dialog
              ref={dialog}
              onCancel={(e) => {
                if (busy) e.preventDefault();
              }}
              onClose={() => {
                setAction(null);
                setMessage("");
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = String(new FormData(e.currentTarget).get("name") ?? "").trim();
                  if (!action.remove && !value) return;
                  void run(async () => {
                    await edit(action.project.id, action.remove ? null : value);
                    dialog.current?.close();
                  });
                }}
              >
                <h2>{action.remove ? "Delete project?" : "Rename project"}</h2>
                {action.remove ? (
                  <p>“{action.project.name}” will be permanently deleted.</p>
                ) : (
                  <input
                    required
                    maxLength={60}
                    aria-label="Project name"
                    name="name"
                    defaultValue={action.project.name}
                  />
                )}
                {feedback}
                <div>
                  <button disabled={busy} type="button" onClick={() => dialog.current?.close()}>
                    Cancel
                  </button>
                  <button disabled={busy} className="ob-primary">
                    {action.remove ? "Delete" : "Save"}
                  </button>
                </div>
              </form>
            </dialog>
          )}
        </>
      )}
    </div>
  );
}
