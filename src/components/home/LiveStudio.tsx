import { useState } from "react";
import {
  WORKSHOP_FILES,
  WORKSHOP_URL,
  addSundayClass,
  renameWorkshop,
  workshopDocument,
  type WorkshopFiles,
} from "@/lib/workshop-example";

const FILE_NAMES = ["index.html", "styles.css", "app.js", "README.md"] as const;

export function LiveStudio() {
  const [files, setFiles] = useState(WORKSHOP_FILES);
  const [active, setActive] = useState<keyof WorkshopFiles>("index.html");
  const [view, setView] = useState<"preview" | "code">("preview");
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const doc = workshopDocument(files, dark);
  const dirty = FILE_NAMES.some((path) => files[path] !== WORKSHOP_FILES[path]);
  const [exported, setExported] = useState(false);

  function resetDemo() {
    setFiles(WORKSHOP_FILES);
    setActive("index.html");
    setView("preview");
    setMobile(false);
    setDark(false);
    setName("");
    setExported(false);
    setMessage("Restored the original workshop example.");
  }

  function applyEdit(html: string, success: string, unchanged: string) {
    if (html === files["index.html"]) {
      setMessage(unchanged);
      return;
    }
    setFiles({ ...files, "index.html": html });
    setActive("index.html");
    setView("preview");
    setMessage(success);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "pottery-workshop.html";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExported(true);
    setMessage("HTML download started. Open the downloaded file in a browser to test it offline.");
  }

  return (
    <section id="live-studio" className="bwlive" aria-labelledby="studio-title">
      <style>{CSS}</style>
      <header className="studio-heading">
        <div>
          <h2 id="studio-title">Edit a weekend class timetable</h2>
          <p>
            No sign-in, API key or credits needed. Change a real example, test it at phone width,
            and export your own HTML. Edits stay in this tab.
          </p>
        </div>
        <a href={WORKSHOP_URL}>Open the original timetable</a>
      </header>
      <noscript>
        <style>{".bwlive .studio-editor{display:none}"}</style>
        <p className="studio-fallback">
          The original timetable shows both days with JavaScript turned off. The walkthrough on the
          examples page explains how the filter works.
        </p>
      </noscript>
      <div className="studio-editor">
        <div className="studio-settings">
          <h3>Try your first edit</h3>
          <ol className="studio-steps" aria-label="Demo steps">
            <li>{dirty ? "Edited" : "Edit"}: rename the workshop or add a class.</li>
            <li>Preview: switch to phone width and select Sunday.</li>
            <li>{exported ? "Download started" : "Export"}: download HTML and open it offline.</li>
          </ol>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              applyEdit(
                renameWorkshop(files["index.html"], name),
                "Updated the page heading and any existing document title.",
                "The heading is unchanged. Check the name and the h1 in index.html.",
              );
            }}
          >
            <label htmlFor="workshop-name">Workshop name</label>
            <div className="studio-input">
              <input
                id="workshop-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                placeholder="Weekend pottery"
              />
              <button type="submit" disabled={!name.trim()}>
                Rename
              </button>
            </div>
          </form>
          <button
            type="button"
            onClick={() =>
              applyEdit(
                addSundayClass(files["index.html"]),
                "Added Surface decoration at 16:00. Select Sunday in the preview to see it.",
                "No class added. Check that the Sunday list exists and the evening class is not already there.",
              )
            }
          >
            Add a Sunday evening class
          </button>
          <button type="button" onClick={resetDemo}>
            Reset demo
          </button>
          <p className="studio-status" role="status">
            {message}
          </p>
          <h3>Project files</h3>
          <div className="studio-files" role="group" aria-label="Project files">
            {FILE_NAMES.map((path) => (
              <button
                type="button"
                key={path}
                aria-pressed={view === "code" && active === path}
                onClick={() => {
                  setActive(path);
                  setView("code");
                }}
              >
                {path}
              </button>
            ))}
          </div>
          <p className="studio-help">
            <a href="/examples">Read the timetable walkthrough</a>
          </p>
        </div>
        <div className="studio-output">
          <div className="studio-toolbar" role="group" aria-label="Studio views">
            <button
              type="button"
              aria-pressed={view === "preview"}
              onClick={() => setView("preview")}
            >
              Preview
            </button>
            <button type="button" aria-pressed={view === "code"} onClick={() => setView("code")}>
              Code
            </button>
            <button
              type="button"
              aria-pressed={mobile}
              onClick={() => {
                setMobile(!mobile);
                setView("preview");
              }}
            >
              Phone width
            </button>
            <button type="button" aria-pressed={dark} onClick={() => setDark(!dark)}>
              Dark palette
            </button>
            <button type="button" className="studio-download" onClick={download}>
              Download HTML
            </button>
          </div>
          {view === "preview" ? (
            <iframe
              className={mobile ? "phone" : ""}
              title="Workshop timetable preview"
              srcDoc={doc}
              sandbox="allow-scripts"
            />
          ) : (
            <div className="studio-code">
              <label htmlFor="studio-source">Edit {active}</label>
              <textarea
                id="studio-source"
                spellCheck={false}
                value={files[active]}
                onChange={(event) => {
                  setFiles({ ...files, [active]: event.target.value });
                  setMessage("");
                }}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const CSS = `
.bwlive{color:#25251f;background:#f6f5f1;font:15px/1.5 Inter,system-ui,sans-serif;border-block:1px solid #dedcd4}
.bwlive .studio-heading,.bwlive .studio-editor,.bwlive .studio-fallback{max-width:1120px;margin:0 auto;padding:24px clamp(16px,3vw,32px)}
.bwlive .studio-heading{display:flex;align-items:baseline;justify-content:space-between;gap:16px 32px;flex-wrap:wrap}
.bwlive h2{font:500 clamp(1.8rem,4vw,2.8rem)/1.08 Newsreader,Georgia,serif;margin:0 0 8px}
.bwlive h3{font-size:1.02rem;margin:0}
.bwlive p{max-width:64ch;margin:0;color:#56544a}
.bwlive a{color:#354d36;text-decoration:underline;text-underline-offset:3px}
.bwlive .studio-editor{display:grid;grid-template-columns:minmax(215px,0.75fr) minmax(0,1.65fr);gap:1px;padding-top:0}
.bwlive .studio-settings,.bwlive .studio-output{min-width:0;padding:16px;background:white;border:1px solid #dddcd5;border-radius:12px}
.bwlive .studio-settings{display:grid;gap:12px;align-content:start}.bwlive .studio-settings form,.bwlive .studio-code{display:grid;gap:6px}
.bwlive .studio-steps{margin:0;padding-inline-start:1.4rem;color:#56544a;font-size:.88rem;list-style:decimal}
.bwlive .studio-steps li+li{margin-top:4px}
.bwlive label{color:#484638;font-weight:600;font-size:.88rem}
.bwlive .studio-input,.bwlive .studio-files,.bwlive .studio-toolbar{display:flex;flex-wrap:wrap;gap:6px}
.bwlive button,.bwlive input{font:inherit;color:inherit;border:1px solid #c9c7be;border-radius:7px;min-height:40px;padding:6px 10px;background:#fff}
.bwlive button{cursor:pointer;font-size:.85rem}.bwlive button:hover,.bwlive button[aria-pressed=true]{background:#eaece4}
.bwlive button:disabled{opacity:.55;cursor:default}.bwlive input{width:0;min-width:110px;flex:1}
.bwlive :is(a,button,input,textarea):focus-visible{outline:3px solid #567143;outline-offset:2px}
.bwlive .studio-status{font-size:.85rem}.bwlive .studio-status:empty{display:none}.bwlive .studio-help{font-size:.88rem}
.bwlive .studio-toolbar{margin-bottom:12px}.bwlive .studio-download{background:#27372b;color:#fff}.bwlive .studio-download:hover{background:#384d39}
.bwlive iframe,.bwlive .studio-code textarea{display:block;width:100%;min-height:370px;border:1px solid #dddcd5;border-radius:8px;background:#fff;color:#25251f}
.bwlive iframe.phone{max-width:360px;margin-inline:auto}.bwlive .studio-code textarea{padding:12px;resize:vertical;font:13px/1.55 ui-monospace,monospace}
@media(max-width:760px){.bwlive .studio-editor{grid-template-columns:minmax(0,1fr);gap:10px}.bwlive .studio-heading{gap:8px}.bwlive .studio-files button,.bwlive .studio-toolbar button{min-height:44px}}
`;

export default LiveStudio;
