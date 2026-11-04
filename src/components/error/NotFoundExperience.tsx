// ---------------------------------------------------------------------------
// NotFoundExperience — the 21st.dev 404 composition, ported to TanStack Router.
//
// Three layers, exactly as in the source component:
//   1. MessageDisplay   — fades in after 1.2s with the 404 copy + two actions
//   2. CharactersAnimation — black silhouette figures sliding across the page
//   3. CircleAnimation  — canvas dot field on the reveal timer
//
// Adaptations for Black Whole:
//   • react-router's navigate() replaced with TanStack Router's router/history
//   • refs and canvas context typed for strict TS (React 19 useRef rules)
//   • the resize listener now genuinely re-runs the canvas instead of
//     dispatching a no-op custom event
//   • reduced-motion users skip straight to the settled message
// The 21st.dev silhouettes are black figures on white cards, so the page is
// white: the cards blend into the background and only the running figures read.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";

export function NotFoundExperience() {
  return (
    <div className="relative flex h-screen w-full items-center justify-center overflow-x-hidden bg-white">
      <MessageDisplay />
      <CharactersAnimation />
      <CircleAnimation />
    </div>
  );
}

// ── 1. Message ────────────────────────────────────────────────────────────

function MessageDisplay() {
  const router = useRouter();
  const navigate = useNavigate();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setIsVisible(true);
      return;
    }
    const timer = setTimeout(() => setIsVisible(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="absolute z-[100] flex h-[90%] w-[90%] flex-col items-center justify-center">
      <div
        className={`flex flex-col items-center transition-opacity duration-500 ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="m-[1%] text-[clamp(22px,4vw,35px)] font-semibold text-black">
          Page Not Found
        </div>
        <div className="m-[1%] text-[clamp(52px,12vw,80px)] font-bold leading-none text-black">
          404
        </div>
        <div className="m-[1%] w-1/2 min-w-[40%] text-center text-[15px] text-black">
          The page you are looking for might have been removed, had its name
          changed, or is temporarily unavailable.
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => router.history.back()}
            className="group flex h-auto cursor-pointer items-center gap-2 border-2 border-black px-6 py-2 text-base font-medium text-black transition-all duration-300 ease-in-out hover:scale-105 hover:bg-black hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-transform group-hover:-translate-x-1"
            >
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            Go Back
          </button>
          <button
            type="button"
            onClick={() => navigate({ to: "/" })}
            className="group flex h-auto cursor-pointer items-center gap-2 bg-black px-6 py-2 text-base font-medium text-white transition-all duration-300 ease-in-out hover:scale-105 hover:bg-gray-900"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-transform group-hover:translate-y-0.5"
            >
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            Go Home
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 2. Characters ─────────────────────────────────────────────────────────

type StickFigure = {
  top?: string;
  bottom?: string;
  src: string;
  transform?: string;
  speedX: number;
  speedRotation?: number;
};

const FIG_1 =
  "https://cdn.21st.dev/assets/mirror/54/54f366bdbf75b7a2d3b9f2264c3ada12aefcaf6e6a467bcecc856ffcd686e52e.svg";
const FIG_2 =
  "https://cdn.21st.dev/assets/mirror/7e/7e48603d6fd3fac9720b25b4b6a06d107feea2d21ef8fa0720921808b9808514.svg";
const FIG_3 =
  "https://cdn.21st.dev/assets/mirror/4f/4fd3a604a36cc8811c341ef3221010ed11e2563d4add29901922d7464c28c186.svg";
const FIG_4 =
  "https://cdn.21st.dev/assets/mirror/66/668d66f4c4d1dbc5c421692b4e5ad644c0f11f0327da214bcae21f78816c6b2f.svg";

const STICK_FIGURES: StickFigure[] = [
  { top: "0%", src: FIG_1, transform: "rotateZ(-90deg)", speedX: 1500 },
  { top: "10%", src: FIG_2, speedX: 3000, speedRotation: 2000 },
  { top: "20%", src: FIG_3, speedX: 5000, speedRotation: 1000 },
  { top: "25%", src: FIG_1, speedX: 2500, speedRotation: 1500 },
  { top: "35%", src: FIG_1, speedX: 2000, speedRotation: 300 },
  { bottom: "5%", src: FIG_4, speedX: 0 },
];

function CharactersAnimation() {
  const charactersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = charactersRef.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    host.innerHTML = "";

    STICK_FIGURES.forEach((figure, index) => {
      const stick = document.createElement("img");
      stick.classList.add("characters");
      stick.style.position = "absolute";
      stick.style.width = "18%";
      stick.style.height = "18%";
      stick.style.pointerEvents = "none";
      if (figure.top) stick.style.top = figure.top;
      if (figure.bottom) stick.style.bottom = figure.bottom;
      stick.src = figure.src;
      stick.alt = "";
      stick.setAttribute("aria-hidden", "true");
      if (figure.transform) stick.style.transform = figure.transform;

      host.appendChild(stick);

      // The last figure stands still.
      if (index === 5) return;

      stick.animate(
        [{ left: "100%" }, { left: "-20%" }],
        { duration: figure.speedX, easing: "linear", fill: "forwards" },
      );

      if (index === 0) return;
      if (figure.speedRotation) {
        stick.animate(
          [{ transform: "rotate(0deg)" }, { transform: "rotate(-360deg)" }],
          {
            duration: figure.speedRotation,
            iterations: Infinity,
            easing: "linear",
          },
        );
      }
    });

    return () => {
      host.innerHTML = "";
    };
  }, []);

  return (
    <div
      ref={charactersRef}
      aria-hidden
      className="pointer-events-none absolute z-10 h-[95%] w-[99%]"
    />
  );
}

// ── 3. Circle field ───────────────────────────────────────────────────────

type Circulo = { x: number; y: number; size: number };

function CircleAnimation() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestIdRef = useRef<number | null>(null);
  const timerRef = useRef(0);
  const circulosRef = useRef<Circulo[]>([]);

  const initArr = (canvas: HTMLCanvasElement) => {
    circulosRef.current = [];
    for (let index = 0; index < 300; index++) {
      const randomX =
        Math.floor(Math.random() * (canvas.width * 3 - canvas.width * 1.2 + 1)) +
        canvas.width * 1.2;
      const randomY =
        Math.floor(Math.random() * (canvas.height - canvas.height * -0.2 + 1)) +
        canvas.height * -0.2;
      circulosRef.current.push({ x: randomX, y: randomY, size: canvas.width / 1000 });
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const draw = () => {
      const context = canvas.getContext("2d");
      if (!context) return;

      timerRef.current++;
      context.setTransform(1, 0, 0, 1, 0, 0);

      const distanceX = canvas.width / 80;
      const growthRate = canvas.width / 1000;

      // On a white page the field is drawn dark so the sweep actually reads.
      context.fillStyle = "rgba(0,0,0,0.045)";
      context.clearRect(0, 0, canvas.width, canvas.height);

      circulosRef.current.forEach((circulo) => {
        context.beginPath();
        if (timerRef.current < 65) {
          circulo.x = circulo.x - distanceX;
          circulo.size = circulo.size + growthRate;
        }
        if (timerRef.current > 65 && timerRef.current < 500) {
          circulo.x = circulo.x - distanceX * 0.02;
          circulo.size = circulo.size + growthRate * 0.2;
        }
        context.arc(circulo.x, circulo.y, circulo.size, 0, 360);
        context.fill();
      });

      if (timerRef.current > 500) {
        if (requestIdRef.current !== null) cancelAnimationFrame(requestIdRef.current);
        return;
      }
      requestIdRef.current = requestAnimationFrame(draw);
    };

    const start = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      timerRef.current = 0;
      if (requestIdRef.current !== null) cancelAnimationFrame(requestIdRef.current);
      initArr(canvas);
      draw();
    };

    start();
    window.addEventListener("resize", start);

    return () => {
      window.removeEventListener("resize", start);
      if (requestIdRef.current !== null) cancelAnimationFrame(requestIdRef.current);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="h-full w-full" />;
}
