import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { isPaymentTarget, PAYMENT_PRODUCTS } from "@/lib/payment-catalog";
import { getPaddleEnvironment } from "@/lib/paddle";
import { useServerFn } from "@tanstack/react-start";
import { getCheckoutReadiness } from "@/lib/payments.functions";
import { PaymentTestModeBanner } from "./PaymentTestModeBanner";

type Rail = "card" | "upi";
const PaymentContext = createContext<(target: string) => Promise<Rail | null>>(() =>
  Promise.resolve(null),
);
export const usePaymentChoice = () => useContext(PaymentContext);

export function PaymentCheckoutProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<{ card: boolean; upi: boolean } | null>(null);
  const getReadiness = useServerFn(getCheckoutReadiness);
  const environment = getPaddleEnvironment();
  const readinessRequest = useRef(0);
  const resolveChoice = useRef<((rail: Rail | null) => void) | null>(null);
  const choose = (value: string) =>
    new Promise<Rail | null>((resolve) => {
      resolveChoice.current?.(null);
      resolveChoice.current = resolve;
      const requestId = ++readinessRequest.current;
      setReadiness(null);
      setTarget(value);
      void getReadiness({ data: { environment } })
        .then((value) => {
          if (readinessRequest.current === requestId) setReadiness(value);
        })
        .catch(() => {
          if (readinessRequest.current === requestId) setReadiness({ card: false, upi: false });
        });
    });
  const finish = (rail: Rail | null) => {
    if (rail && !readiness?.[rail]) return;
    readinessRequest.current++;
    resolveChoice.current?.(rail);
    resolveChoice.current = null;
    setTarget(null);
  };
  const product = target && isPaymentTarget(target) ? PAYMENT_PRODUCTS[target] : null;
  const plan = target === "pro" || target === "premium";
  return (
    <PaymentContext.Provider value={choose}>
      {children}
      <Dialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) finish(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogTitle>Choose how to pay</DialogTitle>
          <DialogDescription>
            {product?.label ?? "Build credits"}. Choose one checkout; we never switch payment
            methods automatically.
          </DialogDescription>
          <PaymentTestModeBanner />
          <p role="status" className="text-sm text-muted-foreground">
            {readiness === null
              ? "Checking checkout availability…"
              : !readiness.card && !readiness.upi
                ? "New paid checkout is temporarily unavailable. Existing subscriptions can still be managed."
                : environment === "sandbox"
                  ? "Owner-only test checkout. No real purchases or access grants."
                  : "Choose an available payment method."}
          </p>
          <div className="space-y-3">
            <Button
              className="w-full"
              disabled={!product || !readiness?.card}
              onClick={() => finish("card")}
            >
              Card checkout
            </Button>
            <p className="text-sm text-muted-foreground">
              {!product
                ? "This product is not listed for card checkout."
                : plan
                  ? `₹${product.amount / 100} per month. Renews automatically until cancelled; taxes shown at checkout.`
                  : `₹${product.amount / 100} once. Bought credits never expire; taxes shown at checkout.`}
            </p>
            <Button
              variant="outline"
              className="w-full"
              disabled={!readiness?.upi}
              onClick={() => finish("upi")}
            >
              UPI checkout
            </Button>
            <p className="text-sm text-muted-foreground">
              {plan
                ? "One-time payment for one month. Does not renew automatically."
                : "One-time payment. Bought credits never expire."}
              {getPaddleEnvironment() === "sandbox" && " UPI is disabled in test mode."}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </PaymentContext.Provider>
  );
}
