export type GamePreviewStatus = "starting" | "ready" | "error" | "unconfirmed";

/** Observe the first frame from inside the opaque iframe. The parent only uses
 * these reports for the status badge. Publishing still uses the saved HTML. */
export function observeGamePreview(html: string, revision: number): string {
  const observer = `<script>
(() => {
  const report = (status) => parent.postMessage({ type: "bw-game-preview", revision: ${revision}, status }, "*");
  let failed = false;
  let timer;
  const fail = () => {
    failed = true;
    clearInterval(timer);
    report("error");
  };
  addEventListener("error", fail);
  addEventListener("unhandledrejection", fail);
  timer = setInterval(() => {
    if (failed || document.body?.dataset.gameReady !== "1") return;
    clearInterval(timer);
    report("ready");
  }, 100);
  setTimeout(() => clearInterval(timer), 12000);
})();
</script>`;
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) {
    const index = head.index + head[0].length;
    return html.slice(0, index) + observer + html.slice(index);
  }
  const opening = /^(\s*(?:<!doctype\b[^>]*>\s*)?(?:<html\b[^>]*>)?)/i.exec(html)?.[0] ?? "";
  return opening + observer + html.slice(opening.length);
}
