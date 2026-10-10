declare module "canvas-confetti" {
  export interface Options {
    particleCount?: number;
    angle?: number;
    spread?: number;
    startVelocity?: number;
    decay?: number;
    gravity?: number;
    drift?: number;
    ticks?: number;
    origin?: { x?: number; y?: number };
    colors?: string[];
    shapes?: string[];
    scalar?: number;
    zIndex?: number;
    disableForReducedMotion?: boolean;
    [key: string]: unknown;
  }
  export interface GlobalOptions {
    resize?: boolean;
    useWorker?: boolean;
    [key: string]: unknown;
  }
  export interface CreateTypes {
    (options?: Options): Promise<null> | null;
    reset: () => void;
  }
  const confetti: CreateTypes & {
    create: (canvas: HTMLCanvasElement, options?: GlobalOptions) => CreateTypes;
  };
  export default confetti;
}
