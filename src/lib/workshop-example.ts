import html from "../../public/worked-examples/pottery-workshop/index.html?raw";
import css from "../../public/worked-examples/pottery-workshop/styles.css?raw";
import js from "../../public/worked-examples/pottery-workshop/app.js?raw";

export const WORKSHOP_URL = "/worked-examples/pottery-workshop/index.html";
export const WORKSHOP_FILES = {
  "index.html": html,
  "styles.css": css,
  "app.js": js,
  "README.md": `# Weekend pottery

Open index.html to see the class timetable. Both days are in the HTML. The
script reveals the day picker and updates the list and spoken count. Styles
control the colours, spacing and focus outline.

The studio's Download HTML button combines the page, styles and script into
one file you can open offline. This README is a project note.`,
};
export type WorkshopFiles = typeof WORKSHOP_FILES;

const darkPalette =
  ":root{--paper:#221e18;--ink:#fff6e7;--muted:#d8c7b1;--card:#322b23;--accent:#f4b396}";

export function workshopDocument(files: WorkshopFiles, dark = false) {
  const styles = files["styles.css"] + (dark ? "\n" + darkPalette : "");
  // Substitute only this project's local assets. Keep the rest of the user's
  // HTML intact, including the head, viewport and any changes to the body.
  return files["index.html"]
    .replace(
      /<link\b(?=[^>]*\bhref=["'](?:\.\/)?styles\.css["'])[^>]*>/i,
      () => "<style>" + styles.replace(/<\/style/gi, "<\\/style") + "</style>",
    )
    .replace(
      /<script\b(?=[^>]*\bsrc=["'](?:\.\/)?app\.js["'])[^>]*>\s*<\/script>/i,
      () => "<script>" + files["app.js"].replace(/<\/script/gi, "<\\/script") + "</script>",
    );
}

export function renameWorkshop(source: string, name: string) {
  if (!name.trim() || !/<h1\b[^>]*>[\s\S]*?<\/h1>/i.test(source)) return source;
  const escaped = name.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return source
    .replace(/(<h1\b[^>]*>)[\s\S]*?(<\/h1>)/i, (_, open, close) => open + escaped + close)
    .replace(/(<title>)[\s\S]*?(<\/title>)/i, (_, open, close) => open + escaped + close);
}

export function addSundayClass(source: string) {
  if (source.includes('id="sunday-evening"')) return source;
  return source.replace(
    /(<ul\b[^>]*\bid=["']sunday-classes["'][^>]*>[\s\S]*?)(\s*<\/ul>)/i,
    (_, items, end) =>
      items +
      '\n          <li id="sunday-evening"><time datetime="16:00">16:00</time><span>Surface decoration</span></li>' +
      end,
  );
}
