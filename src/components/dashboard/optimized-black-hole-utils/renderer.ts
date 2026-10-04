/**
 * Optimized black-hole renderer host.
 *
 * The heavy WebGL module (three.js + the shader) is loaded lazily so it never
 * lands in the dashboard's first bundle. `createRenderer` returns a tiny handle
 * with a `ready` promise that resolves once the first frame is on screen, and a
 * `dispose` that is safe to call at any point — even while the module is still
 * loading.
 */

export type BlackHoleRendererHandle = {
  /** Resolves once the first frame has rendered (or when WebGL is unavailable). */
  ready: Promise<void>;
  /** Stops the render loop and releases the WebGL context. Always safe to call. */
  dispose: () => void;
};

export function createRenderer({ canvas }: { canvas: HTMLCanvasElement }): BlackHoleRendererHandle {
  let disposed = false;
  let instance: { dispose: () => void } | null = null;

  const ready = new Promise<void>((resolve) => {
    void (async () => {
      try {
        const { BlackHoleRenderer } = await import("@/components/ui/black-hole-utils/renderer");
        if (disposed) return;
        instance = new BlackHoleRenderer(canvas, {});
        // The constructor paints the first frame synchronously; fade it in.
        resolve();
      } catch (error) {
        // WebGL unavailable or the module failed to load — resolve quietly so
        // the host can show its static background instead of hanging invisible.
        console.error("Black hole renderer unavailable:", error);
        resolve();
      }
    })();
  });

  return {
    ready,
    dispose: () => {
      disposed = true;
      instance?.dispose();
      instance = null;
    },
  };
}
