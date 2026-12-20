import { useState } from "react";
import { cafeFiles, cafeIssue, sampleCafe } from "@/lib/cafe-example";

const styles = `
.cafe{background:#f7f7f1;color:#1d241b;padding:clamp(44px,7vw,96px) max(5%,calc(50% - 520px));font:16px/1.55 Inter,system-ui,sans-serif}
.cafe h2,.cafe h3{font:450 clamp(36px,5vw,64px)/1.04 Newsreader,Georgia,serif;letter-spacing:-.05em;margin:14px 0}
.cafe p{max-width:660px;margin:12px 0}.cafe a{text-decoration:underline;text-underline-offset:4px;color:inherit}
.cafe small{font:600 12px/1.5 monospace;letter-spacing:.14em;text-transform:uppercase}
.cafe-grid{display:grid;grid-template-columns:1fr 1.15fr;gap:clamp(22px,5vw,68px);margin-top:32px}
.cafe-grid>div{min-width:0}.cafe label{display:block;font-size:13px;font-weight:550}
.cafe input{display:block;width:100%;box-sizing:border-box;padding:11px 12px;margin-top:5px;border:1px solid #b5b9aa;background:#fff;color:#1d241b;border-radius:9px;font-size:16px}
.cafe-row{display:grid;grid-template-columns:minmax(0,1fr) 104px;gap:14px;margin-top:14px}
.cafe button{cursor:pointer;border:0;border-radius:30px;background:#233724;color:white;font:600 14px system-ui;padding:14px 20px}
.cafe button:disabled{opacity:.55;cursor:default}.cafe button:enabled:hover{filter:brightness(1.2)}
.cafe :focus-visible{outline:3px solid #47713a;outline-offset:3px}
.cafe .cafe-reset{background:none;color:inherit;text-decoration:underline}
.cafe .cafe-sheet{align-self:stretch;background:#efe6cc;color:#392613;border:1px solid #dccfae;border-radius:18px;padding:clamp(22px,4vw,48px);display:flex;flex-direction:column;justify-content:center;align-items:flex-start;overflow-wrap:anywhere}
.cafe-sheet button{background:#743112;margin-top:16px}.cafe-sheet h3{font-family:Georgia,serif}
.cafe-sheet ul{padding:0;width:100%}.cafe-sheet li{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #9b866b;padding:12px 0}
.cafe .cafe-note{font-size:14px;margin-top:20px}.cafe [role=status]{font-size:14px}
@media(max-width:740px){.cafe-grid{grid-template-columns:1fr}.cafe-sheet{min-height:300px}}
`;

export function CafeBuilder() {
  const [shop, setShop] = useState(sampleCafe);
  const [menu, setMenu] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const issue = cafeIssue(shop);
  function edit(next: typeof shop) {
    setShop(next);
    setMessage("");
  }
  async function download() {
    if (issue || busy) return;
    setBusy(true);
    try {
      const { projectArchive } = await import("@/lib/project-archive");
      const url = URL.createObjectURL(projectArchive(cafeFiles(shop)));
      const a = document.createElement("a");
      a.href = url;
      a.download = "cafe-site.zip";
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMessage("ZIP prepared. Unzip the folder and open index.html.");
    } catch {
      setMessage("Couldn’t prepare the ZIP. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="watch-build" className="cafe" aria-labelledby="cafe-title">
      <style>{styles}</style>
      <small>Free website starter · No account required</small>
      <h2 id="cafe-title">Make a two-page café site</h2>
      <p>
        Replace the sample drinks and prices with your own. The home page shows the lowest price on
        the menu. Try raising the filter coffee price above ₹140 and see which drink sets the new
        starting price.
      </p>
      <div className="cafe-grid">
        <div>
          <label>
            Café name
            <input
              maxLength={48}
              value={shop.name}
              onChange={(e) => edit({ ...shop, name: e.target.value })}
            />
          </label>
          {shop.drinks.map((drink, i) => (
            <div className="cafe-row" key={i}>
              {(["name", "price"] as const).map((field) => (
                <label key={field}>
                  {field === "name" ? "Drink " + (i + 1) : "Price (₹)"}
                  <input
                    aria-label={field === "price" ? "Price for drink " + (i + 1) : undefined}
                    inputMode={field === "price" ? "numeric" : "text"}
                    maxLength={field === "price" ? 5 : 36}
                    value={drink[field]}
                    onChange={(e) =>
                      edit({
                        ...shop,
                        drinks: shop.drinks.map((d, j) =>
                          i === j ? { ...d, [field]: e.target.value } : d,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ))}
          <p role="status">{issue || message}</p>
          <button disabled={!!issue || busy} onClick={download}>
            {busy ? "Preparing…" : "Download site ZIP"}
          </button>
          <button
            className="cafe-reset"
            onClick={() => {
              edit(sampleCafe);
              setMenu(false);
            }}
          >
            Reset
          </button>
        </div>
        <div className="cafe-sheet" aria-label="Café preview" role="region">
          <small>☕ &nbsp; {menu ? shop.name.trim() : "Coffee house"}</small>
          <h3>{menu ? "Our menu" : shop.name.trim()}</h3>
          {menu ? (
            <ul>
              {shop.drinks.map((d, i) => (
                <li key={i}>
                  <span>{d.name.trim()}</span>
                  <b>{issue ? "—" : "₹" + Number(d.price)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p aria-live="polite">
              {issue
                ? "Complete the menu to see the starting price."
                : "From ₹" + Math.min(...shop.drinks.map((d) => Number(d.price))) + " per cup"}
            </p>
          )}
          <button onClick={() => setMenu(!menu)}>{menu ? "← Home" : "View menu →"}</button>
        </div>
      </div>
      <p className="cafe-note">
        This editor runs in your tab. Download before leaving to keep your changes. The two HTML
        files share one stylesheet and work offline.{" "}
        <a href="/examples#cafe">How to test the links</a>
      </p>
    </section>
  );
}
