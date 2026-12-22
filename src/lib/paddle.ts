import { resolvePaddlePrice } from "@/utils/payments.functions";

const clientToken = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"] as string | undefined;

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Paddle: any;
  }
}

// Single source of truth for which payment environment the browser is in,
// derived from the token prefix so it stays right after the publish-time swap.
export function getPaddleEnvironment(): "sandbox" | "live" {
  return clientToken?.startsWith("test_") ? "sandbox" : "live";
}

let paddleReady: Promise<void> | null = null;

export function initializePaddle(): Promise<void> {
  // Live checkout stays disabled in the application until authoritative
  // transaction binding and an atomic cross-rail reservation are verified.
  if (getPaddleEnvironment() !== "sandbox")
    return Promise.reject(new Error("Live card checkout is temporarily unavailable."));
  if (paddleReady) return paddleReady;
  if (!clientToken) {
    return Promise.reject(new Error("VITE_PAYMENTS_CLIENT_TOKEN is not set"));
  }
  paddleReady = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.onload = () => {
      // Paddle.js expects "production", not "live".
      window.Paddle.Environment.set(
        getPaddleEnvironment() === "sandbox" ? "sandbox" : "production",
      );
      window.Paddle.Initialize({ token: clientToken });
      resolve();
    };
    script.onerror = () => {
      paddleReady = null;
      reject(new Error("Could not load the checkout."));
    };
    document.head.appendChild(script);
  });
  return paddleReady;
}

export async function getPaddlePriceId(priceId: string): Promise<string> {
  return resolvePaddlePrice({ data: { priceId, environment: getPaddleEnvironment() } });
}
