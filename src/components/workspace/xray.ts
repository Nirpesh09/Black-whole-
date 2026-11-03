/**
 * X-Ray Edit — point at any element on the live preview, describe the change,
 * and the agent patches exactly that element.
 *
 * This module injects a small, dependency-free script into the preview HTML.
 * The script only ever *reads* the page: it draws its own overlay, shows a
 * floating instruction box, and posts the element's context to the parent
 * window. The parent (workspace) turns that into an agent prompt.
 *
 * Design rules (this is product UI, not a debug tool):
 *  - never mutate the page's own elements (no inline outlines, no cursor or
 *    position overrides) — a highlight overlay is drawn above the page, so a
 *    site's layout, hover styles and z-index are untouched;
 *  - a single calm surface: neutral dark panel, one accent action, keyboard
 *    complete (Enter applies, Escape backs out), nothing decorative.
 */

const XRAY_SCRIPT = `
(function () {
  if (window.__bhXrayActive) return;
  window.__bhXrayActive = true;

  var ACCENT = "#4f46e5";
  var HOVER = "rgba(79,70,229,.55)";
  var SELECT = ACCENT;
  var ownNodes = [];

  var hoverEl = null;
  var selEl = null;
  var tip = null;
  var box = null;
  var panel = null;
  var rafPending = false;

  function own(node) {
    for (var i = 0; i < ownNodes.length; i++) {
      if (ownNodes[i] === node || (ownNodes[i].contains && ownNodes[i].contains(node))) return true;
    }
    return false;
  }

  function installStyle() {
    if (document.querySelector("style[data-bh-xray]")) return;
    var s = document.createElement("style");
    s.setAttribute("data-bh-xray", "1");
    s.textContent = [
      /* page-level cursor while picking */
      "html[data-bh-xray-picking],html[data-bh-xray-picking] *{cursor:crosshair!important}",
      /* highlight overlay */
      ".bhx-box{position:fixed;z-index:2147483644;pointer-events:none;border:1.5px solid " + HOVER + ";",
      "background:rgba(79,70,229,.06);border-radius:3px;transition:all .06s linear}",
      ".bhx-box[data-selected='1']{border-color:" + SELECT + ";background:rgba(79,70,229,.10);border-width:2px}",
      ".bhx-tip{position:fixed;z-index:2147483645;pointer-events:none;padding:3px 6px;border-radius:4px;",
      "background:" + ACCENT + ";color:#fff;font:500 11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;",
      "max-width:60vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      /* panel */
      ".bhx-panel{position:fixed;z-index:2147483647;width:320px;max-width:calc(100vw - 24px);",
      "background:#14161a;color:#e8eaed;border:1px solid rgba(255,255,255,.10);border-radius:10px;",
      "box-shadow:0 16px 48px rgba(0,0,0,.55),0 1px 0 rgba(255,255,255,.04) inset;",
      "font:13px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;overflow:hidden}",
      ".bhx-head{display:flex;align-items:center;gap:8px;padding:9px 10px;border-bottom:1px solid rgba(255,255,255,.07)}",
      ".bhx-tag{font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#c7cbd1;",
      "background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.07);border-radius:5px;",
      "padding:4px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:230px}",
      ".bhx-x{margin-left:auto;display:flex;align-items:center;justify-content:center;width:22px;height:22px;",
      "border:0;border-radius:5px;background:transparent;color:#9aa0a6;cursor:pointer;font-size:14px;line-height:1}",
      ".bhx-x:hover{background:rgba(255,255,255,.08);color:#fff}",
      ".bhx-body{padding:10px}",
      ".bhx-input{display:block;width:100%;box-sizing:border-box;min-height:64px;max-height:180px;resize:vertical;",
      "background:#0f1114;color:#e8eaed;border:1px solid rgba(255,255,255,.12);border-radius:6px;",
      "padding:8px 9px;font:13px/1.45 inherit;outline:none}",
      ".bhx-input::placeholder{color:#6f757c}",
      ".bhx-input:focus{border-color:" + ACCENT + "}",
      ".bhx-foot{display:flex;align-items:center;gap:8px;padding:0 10px 10px}",
      ".bhx-hint{font-size:11px;color:#7b8188;flex:1;min-width:0}",
      ".bhx-btn{border-radius:6px;font:600 12px/1 inherit;padding:8px 12px;cursor:pointer;border:1px solid transparent}",
      ".bhx-cancel{background:transparent;color:#c7cbd1;border-color:rgba(255,255,255,.14)}",
      ".bhx-cancel:hover{background:rgba(255,255,255,.06)}",
      ".bhx-send{background:" + ACCENT + ";color:#fff}",
      ".bhx-send:hover{background:#4338ca}",
      ".bhx-send:disabled{background:#2a2d33;color:#7b8188;cursor:default}",
    ].join("");
    document.head.appendChild(s);
  }

  function ensureOverlay() {
    if (!box) {
      box = document.createElement("div");
      box.className = "bhx-box";
      box.setAttribute("data-bh-xray-own", "1");
      document.body.appendChild(box);
      ownNodes.push(box);
    }
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "bhx-tip";
      tip.setAttribute("data-bh-xray-own", "1");
      document.body.appendChild(tip);
      ownNodes.push(tip);
    }
  }

  function tagFor(el) {
    if (!el || el.nodeType !== 1) return "";
    var out = el.tagName.toLowerCase();
    if (el.id) out += "#" + el.id;
    var cls = (el.getAttribute("class") || "").trim();
    if (cls) out += "." + cls.split(/\\s+/).slice(0, 2).join(".");
    return out;
  }

  function paint(el, selected) {
    if (!el || el === document.documentElement || el === document.body) {
      if (box) box.style.display = "none";
      if (tip) tip.style.display = "none";
      return;
    }
    ensureOverlay();
    var r = el.getBoundingClientRect();
    box.style.display = "block";
    box.style.top = r.top + "px";
    box.style.left = r.left + "px";
    box.style.width = r.width + "px";
    box.style.height = r.height + "px";
    box.setAttribute("data-selected", selected ? "1" : "0");
    tip.style.display = "block";
    tip.textContent = tagFor(el);
    var ty = r.top - 22;
    if (ty < 6) ty = r.top + 4;
    tip.style.top = ty + "px";
    tip.style.left = Math.max(6, Math.min(r.left, window.innerWidth - tip.offsetWidth - 8)) + "px";
  }

  function clearPaint() {
    if (box) box.style.display = "none";
    if (tip) tip.style.display = "none";
  }

  function scheduleRepaint() {
    if (rafPending || !selEl) return;
    rafPending = true;
    requestAnimationFrame(function () {
      rafPending = false;
      if (selEl) paint(selEl, true);
      else clearPaint();
    });
  }

  function snippet(str, max) {
    if (!str) return "";
    str = String(str).replace(/\\s+/g, " ").trim();
    return str.length > max ? str.slice(0, max) + "…" : str;
  }

  /** Serializes the element without our overlay or transient runtime styles. */
  function cleanHtml(el) {
    var clone = el.cloneNode(false);
    var style = clone.getAttribute("style") || "";
    if (style) {
      style = style
        .split(";")
        .filter(function (decl) {
          var prop = decl.split(":")[0].trim().toLowerCase();
          return prop && prop !== "outline" && prop !== "outline-offset" && prop !== "cursor";
        })
        .join(";");
      if (style) clone.setAttribute("style", style);
      else clone.removeAttribute("style");
    }
    // Text-only children keep the payload small and stable; structure is
    // conveyed by the tag + text the parent already receives.
    var text = "";
    el.childNodes.forEach(function (n) {
      if (n.nodeType === 3) text += n.textContent || "";
    });
    if (text.trim()) clone.textContent = snippet(text, 240);
    return clone.outerHTML;
  }

  function closePanel() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    ownNodes = ownNodes.filter(function (n) { return n !== panel; });
  }

  function deselect() {
    closePanel();
    selEl = null;
    clearPaint();
    document.documentElement.removeAttribute("data-bh-xray-picking");
  }

  function select(el) {
    selEl = el;
    paint(el, true);
    document.documentElement.setAttribute("data-bh-xray-picking", "1");

    panel = document.createElement("div");
    panel.className = "bhx-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Describe the change");
    ownNodes.push(panel);

    var head = document.createElement("div");
    head.className = "bhx-head";
    var tag = document.createElement("span");
    tag.className = "bhx-tag";
    tag.textContent = tagFor(el);
    var x = document.createElement("button");
    x.className = "bhx-x";
    x.type = "button";
    x.setAttribute("aria-label", "Cancel");
    x.textContent = "\\u00d7";
    head.appendChild(tag);
    head.appendChild(x);

    var body = document.createElement("div");
    body.className = "bhx-body";
    var ta = document.createElement("textarea");
    ta.className = "bhx-input";
    ta.placeholder = "What should change here?";
    body.appendChild(ta);

    var foot = document.createElement("div");
    foot.className = "bhx-foot";
    var hint = document.createElement("span");
    hint.className = "bhx-hint";
    hint.textContent = "Enter to apply · Esc to cancel";
    var cancel = document.createElement("button");
    cancel.className = "bhx-btn bhx-cancel";
    cancel.type = "button";
    cancel.textContent = "Cancel";
    var send = document.createElement("button");
    send.className = "bhx-btn bhx-send";
    send.type = "button";
    send.textContent = "Apply change";
    send.disabled = true;
    foot.appendChild(hint);
    foot.appendChild(cancel);
    foot.appendChild(send);

    panel.appendChild(head);
    panel.appendChild(body);
    panel.appendChild(foot);
    document.body.appendChild(panel);

    // Anchor under the element, clamped to the viewport.
    var r = el.getBoundingClientRect();
    var top = r.bottom + 8;
    var left = Math.max(12, Math.min(r.left, window.innerWidth - 332));
    if (top + panel.offsetHeight > window.innerHeight - 12) {
      top = Math.max(12, r.top - panel.offsetHeight - 8);
    }
    panel.style.top = top + "px";
    panel.style.left = left + "px";

    ta.addEventListener("input", function () {
      send.disabled = !(ta.value || "").trim();
    });

    function submit() {
      var instruction = (ta.value || "").trim();
      if (!instruction) { ta.focus(); return; }
      var rect = el.getBoundingClientRect();
      try {
        parent.postMessage(
          {
            type: "bh-xray",
            kind: "edit",
            target: tagFor(el),
            text: snippet(el.innerText, 200),
            html: snippet(cleanHtml(el), 900),
            rect: {
              x: Math.round(rect.left),
              y: Math.round(rect.top),
              w: Math.round(rect.width),
              h: Math.round(rect.height),
            },
            instruction: instruction,
          },
          "*"
        );
      } catch (err) {}
      deselect();
    }

    send.addEventListener("click", function (e) { e.stopPropagation(); submit(); });
    cancel.addEventListener("click", function (e) { e.stopPropagation(); deselect(); });
    x.addEventListener("click", function (e) { e.stopPropagation(); deselect(); });
    ta.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); deselect(); }
      else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
    });
    panel.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    panel.addEventListener("click", function (e) { e.stopPropagation(); });

    setTimeout(function () { ta.focus(); }, 0);
  }

  installStyle();
  ensureOverlay();

  document.addEventListener(
    "pointerover",
    function (e) {
      if (selEl || own(e.target)) return;
      var el = e.target;
      if (!el || el.nodeType !== 1 || el === document.documentElement || el === document.body) {
        clearPaint();
        return;
      }
      hoverEl = el;
      paint(el, false);
    },
    true
  );

  document.addEventListener(
    "pointerdown",
    function (e) {
      if (own(e.target)) return;
      if (e.button !== 0) return;
      if (selEl) { deselect(); e.preventDefault(); e.stopPropagation(); return; }
      var el = e.target;
      if (!el || el.nodeType !== 1 || el === document.documentElement || el === document.body) return;
      e.preventDefault();
      e.stopPropagation();
      select(el);
    },
    true
  );

  document.addEventListener(
    "click",
    function (e) {
      // Keep a picked element's own links/buttons from navigating.
      if (own(e.target)) return;
      if (selEl || hoverEl) { e.preventDefault(); e.stopPropagation(); }
    },
    true
  );

  document.addEventListener(
    "keydown",
    function (e) {
      if (e.key === "Escape") {
        if (selEl) deselect();
        else clearPaint();
      }
    },
    true
  );

  window.addEventListener("scroll", scheduleRepaint, true);
  window.addEventListener("resize", scheduleRepaint);
})();
`;

/** Injects the X-Ray script into the preview HTML (no-op when already present). */
export function injectXray(html: string): string {
  if (!html) return html;
  // A generated site can ship its own CSP meta that would block our inline
  // script (that is one of the ways X-Ray silently did nothing). The preview
  // already runs in a sandboxed frame with scripts-only permissions, so the
  // site's own meta CSP adds nothing there — strip it for the picking frame.
  let out = html.replace(
    /<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi,
    "",
  );
  if (out.includes("data-bh-xray")) return out;
  const script = `<script data-bh-xray="1">${XRAY_SCRIPT}</script>`;
  if (/<\/body>/i.test(out)) return out.replace(/<\/body>/i, `${script}</body>`);
  return out + script;
}

export type XrayEditRequest = {
  type: "bh-xray";
  kind: "edit";
  target: string;
  text: string;
  html: string;
  rect: { x: number; y: number; w: number; h: number };
  instruction: string;
};

/** Builds the agent prompt from an X-Ray selection. */
export function xrayPromptFor(r: XrayEditRequest): string {
  return [
    "X-RAY EDIT — the user pointed at one specific element on the live page.",
    "",
    `Target element: ${r.target}`,
    r.text ? `Visible text: "${r.text}"` : "",
    "",
    "Element HTML:",
    "```html",
    r.html,
    "```",
    "",
    `Requested change: ${r.instruction}`,
    "",
    "Apply this change to exactly this element and its immediate context. Keep the rest of the page identical. Write the updated file(s).",
  ]
    .filter(Boolean)
    .join("\n");
}
