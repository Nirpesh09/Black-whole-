/**
 * X-Ray Edit — point at any element on the live preview, describe the change,
 * and the agent patches exactly that element.
 *
 * This module injects a small, dependency-free script into the preview HTML.
 * The script only ever *reads* the page: it outlines the hovered/selected
 * element, shows a floating instruction box, and posts the element's context
 * to the parent window. The parent (workspace) turns that into an agent prompt.
 */

const XRAY_SCRIPT = `
(function () {
  if (window.__bhXrayActive) return;
  window.__bhXrayActive = true;

  var hoverEl = null;
  var selEl = null;
  var panel = null;

  var HOVER_COLOR = "#8b5cf6";
  var SELECT_COLOR = "#ec4899";

  function stylePanel() {
    var s = document.createElement("style");
    s.setAttribute("data-bh-xray", "1");
    s.textContent =
      "[data-bh-xray-owned]{pointer-events:auto} " +
      ".bh-xray-panel{position:fixed;z-index:2147483647;width:300px;max-width:calc(100vw - 24px);" +
      "background:#0b0e10;color:#e7e9ea;border:1px solid rgba(139,92,246,.55);border-radius:12px;" +
      "box-shadow:0 12px 40px rgba(0,0,0,.55),0 0 0 1px rgba(139,92,246,.15);" +
      "font:12px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:10px;}" +
      ".bh-xray-panel .bh-xr-head{display:flex;align-items:center;gap:6px;margin-bottom:8px;}" +
      ".bh-xray-panel .bh-xr-dot{width:8px;height:8px;border-radius:50%;background:" + SELECT_COLOR + ";" +
      "box-shadow:0 0 8px " + SELECT_COLOR + ";flex:none;}" +
      ".bh-xray-panel .bh-xr-sum{font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:#a78bfa;" +
      "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}" +
      ".bh-xray-panel textarea{width:100%;box-sizing:border-box;min-height:56px;resize:vertical;" +
      "background:#12151a;color:#e7e9ea;border:1px solid rgba(255,255,255,.14);border-radius:8px;" +
      "padding:8px;font:12px/1.5 inherit;outline:none}" +
      ".bh-xray-panel textarea:focus{border-color:rgba(139,92,246,.7)}" +
      ".bh-xray-panel .bh-xr-row{display:flex;gap:8px;margin-top:8px;align-items:center}" +
      ".bh-xray-panel button{border-radius:8px;font:600 11px/1 inherit;padding:7px 12px;cursor:pointer;border:none}" +
      ".bh-xray-panel .bh-xr-send{background:linear-gradient(90deg,#8b5cf6,#ec4899);color:#fff;flex:1}" +
      ".bh-xray-panel .bh-xr-cancel{background:transparent;color:#8b9099;border:1px solid rgba(255,255,255,.14)}" +
      ".bh-xray-panel .bh-xr-hint{margin-top:6px;color:#6b7280;font:10px/1.4 inherit}";
    document.head.appendChild(s);
  }

  function isOwn(node) {
    if (!node || node.nodeType !== 1) return true;
    return !!(node.closest && node.closest("[data-bh-xray-owned]"));
  }

  function clearHover() {
    if (hoverEl) {
      hoverEl.style.outline = hoverEl.__bhPrevOutline || "";
      delete hoverEl.__bhPrevOutline;
      hoverEl = null;
    }
  }

  function paint(el, color) {
    if (!el.__bhPrevOutline) el.__bhPrevOutline = el.style.outline;
    el.style.outline = "2px solid " + color;
    el.style.outlineOffset = "1px";
  }
  function unpaint(el) {
    if (!el) return;
    el.style.outline = el.__bhPrevOutline || "";
    delete el.__bhPrevOutline;
  }

  document.addEventListener(
    "mouseover",
    function (e) {
      if (selEl || isOwn(e.target)) return;
      if (e.target === hoverEl) return;
      clearHover();
      if (e.target === document.documentElement || e.target === document.body) return;
      hoverEl = e.target;
      paint(hoverEl, HOVER_COLOR);
    },
    true
  );

  document.addEventListener(
    "mousedown",
    function (e) {
      if (isOwn(e.target)) return;
      if (selEl) {
        e.preventDefault();
        e.stopPropagation();
        deselect();
        return;
      }
      if (!e.target || e.target === document.documentElement || e.target === document.body) return;
      e.preventDefault();
      e.stopPropagation();
      clearHover();
      select(e.target);
    },
    true
  );

  function snippet(str, max) {
    if (!str) return "";
    str = String(str).replace(/\\s+/g, " ").trim();
    return str.length > max ? str.slice(0, max) + "…" : str;
  }

  function describe(el) {
    var tag = el.tagName.toLowerCase();
    var bits = [tag];
    if (el.id) bits.push("#" + el.id);
    var cls = (el.getAttribute("class") || "").trim();
    if (cls) bits.push("." + cls.split(/\\s+/).slice(0, 4).join("."));
    return bits.join("");
  }

  /**
   * Serializes the element for the AI without the picker's own outline /
   * box-shadow / cursor styles that paint() added to it.
   */
  function cleanHtml(el) {
    var clone = el.cloneNode(false);
    var style = clone.getAttribute("style") || "";
    style = style
      .split(";")
      .filter(function (decl) {
        var prop = decl.split(":")[0].trim().toLowerCase();
        return prop && prop !== "outline" && prop !== "outline-offset" && prop !== "box-shadow" && prop !== "cursor";
      })
      .join(";");
    if (style) clone.setAttribute("style", style);
    else clone.removeAttribute("style");
    // Re-attach light children (text nodes and elements) without styles.
    el.childNodes.forEach(function (n) {
      if (n.nodeType === 3) {
        clone.appendChild(document.createTextNode(n.textContent || ""));
      } else if (n.nodeType === 1) {
        clone.appendChild(cleanHtml(n));
      }
    });
    return clone.outerHTML;
  }

  function select(el) {
    selEl = el;
    paint(selEl, SELECT_COLOR);
    stylePanel();
    panel = document.createElement("div");
    panel.className = "bh-xray-panel";
    panel.setAttribute("data-bh-xray-owned", "1");

    var head = document.createElement("div");
    head.className = "bh-xr-head";
    var dot = document.createElement("span");
    dot.className = "bh-xr-dot";
    var sum = document.createElement("span");
    sum.className = "bh-xr-sum";
    sum.textContent = describe(selEl) + "  " + snippet(selEl.innerText, 46);
    head.appendChild(dot);
    head.appendChild(sum);

    var ta = document.createElement("textarea");
    ta.placeholder = "Describe what to change here…";
    ta.setAttribute("data-bh-xray-owned", "1");

    var row = document.createElement("div");
    row.className = "bh-xr-row";
    var send = document.createElement("button");
    send.className = "bh-xr-send";
    send.textContent = "⚡ Fix this with AI";
    var cancel = document.createElement("button");
    cancel.className = "bh-xr-cancel";
    cancel.textContent = "Cancel";
    row.appendChild(send);
    row.appendChild(cancel);

    var hint = document.createElement("div");
    hint.className = "bh-xr-hint";
    hint.textContent = "The AI edits only this element. Esc to cancel.";

    panel.appendChild(head);
    panel.appendChild(ta);
    panel.appendChild(row);
    panel.appendChild(hint);
    document.body.appendChild(panel);

    // Place near the element, clamped to the viewport.
    var r = selEl.getBoundingClientRect();
    var top = r.bottom + 10;
    var left = Math.max(12, Math.min(r.left, window.innerWidth - 312));
    if (top + 210 > window.innerHeight) top = Math.max(12, r.top - 215);
    panel.style.top = top + "px";
    panel.style.left = left + "px";

    setTimeout(function () {
      ta.focus();
    }, 0);

    function submit() {
      var instruction = (ta.value || "").trim();
      if (!instruction) {
        ta.focus();
        return;
      }
      parent.postMessage(
        {
          type: "bh-xray",
          kind: "edit",
          target: describe(selEl),
          text: snippet(selEl.innerText, 160),
          // Strip the X-Ray highlight styles before capturing, so the AI sees
          // the element exactly as the real site renders it.
          html: snippet(cleanHtml(selEl), 700),
          rect: {
            x: Math.round(r.left),
            y: Math.round(r.top),
            w: Math.round(r.width),
            h: Math.round(r.height),
          },
          instruction: instruction,
        },
        "*"
      );
      deselect();
    }

    send.addEventListener("click", function (e) {
      e.stopPropagation();
      submit();
    });
    ta.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        deselect();
      } else if (e.key === "Enter" && !e.shiftKey) {
        // Enter sends; Shift+Enter starts a new line.
        e.preventDefault();
        submit();
      }
    });
    cancel.addEventListener("click", function (e) {
      e.stopPropagation();
      deselect();
    });
    panel.addEventListener("mousedown", function (e) {
      e.stopPropagation();
    });
  }

  function deselect() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    unpaint(selEl);
    selEl = null;
  }

  document.addEventListener(
    "keydown",
    function (e) {
      if (e.key === "Escape" && selEl) deselect();
    },
    true
  );
})();
`;

/** Injects the X-Ray script into the preview HTML (no-op when already present). */
export function injectXray(html: string): string {
  if (!html || html.includes("bh-xray")) return html;
  const script = `<script data-bh-xray="1">${XRAY_SCRIPT}</script>`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${script}</body>`);
  return html + script;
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
    "⚡ X-RAY EDIT — the user pointed at one specific element on the page.",
    "",
    `Target element: ${r.target}`,
    r.text ? `Visible text: "${r.text}"` : "",
    "",
    "Element HTML (may be truncated):",
    "```html",
    r.html,
    "```",
    "",
    `Requested change: ${r.instruction}`,
    "",
    "Apply this change to exactly this element (and its immediate context). Keep every other part of the page identical. Rebuild the full page HTML with the fix applied.",
  ]
    .filter(Boolean)
    .join("\n");
}
