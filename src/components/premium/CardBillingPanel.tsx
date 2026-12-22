import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  getCardBilling,
  previewCardPlanChange,
  changeCardPlan,
  cancelCardSubscription,
  openCardPortal,
} from "@/lib/payments.functions";
import { getPaddleEnvironment } from "@/lib/paddle";
import { useAuth } from "@/hooks/use-auth";

export function CardBillingPanel() {
  return (
    <>
      <CardBillingPanelForEnvironment environment="live" />
      {getPaddleEnvironment() === "sandbox" && (
        <CardBillingPanelForEnvironment environment="sandbox" />
      )}
    </>
  );
}

function CardBillingPanelForEnvironment({ environment }: { environment: "live" | "sandbox" }) {
  const { user } = useAuth();
  const getBilling = useServerFn(getCardBilling);
  const previewChange = useServerFn(previewCardPlanChange);
  const change = useServerFn(changeCardPlan);
  const cancel = useServerFn(cancelCardSubscription);
  const portal = useServerFn(openCardPortal);
  const queryClient = useQueryClient();
  const [confirmation, setConfirmation] = useState<{
    plan?: "pro" | "premium";
    amount?: string;
    message: string;
  } | null>(null);
  const billing = useQuery({
    queryKey: ["card-billing", user?.id, environment],
    queryFn: () => getBilling({ data: { environment } }),
    enabled: !!user,
    retry: false,
  });
  const action = useMutation({
    mutationFn: async (kind: "preview" | "confirm" | "portal") => {
      if (kind === "portal") {
        const tab = window.open("about:blank", "_blank");
        if (tab) tab.opener = null;
        try {
          const result = await portal({ data: { environment } });
          if (tab) tab.location.href = result.url;
          else window.location.href = result.url;
        } catch (e) {
          tab?.close();
          throw e;
        }
        return;
      }
      if (kind === "preview") {
        const plan = billing.data?.plan === "premium" ? "pro" : "premium";
        const result = await previewChange({ data: { environment, plan } });
        const price = new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: result.currency,
        }).format(
          Number(result.amount) / (["JPY", "KRW", "VND"].includes(result.currency) ? 1 : 100),
        );
        setConfirmation({
          plan,
          amount: result.amount,
          message: result.immediate
            ? `Upgrade to Premium now for ${price}. The price is prorated for the remaining month.`
            : `Switch to Pro at the next renewal (${result.effectiveAt ? new Date(result.effectiveAt).toLocaleDateString() : "end of month"}). Premium stays until then; no charge today.`,
        });
        return;
      }
      const result = confirmation?.plan
        ? await change({
            data: {
              environment,
              plan: confirmation.plan,
              confirmedAmount: confirmation.amount ?? "0",
            },
          })
        : await cancel({ data: { environment } });
      toast.success(result.message);
      setConfirmation(null);
      await queryClient.invalidateQueries({ queryKey: ["card-billing"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not update billing."),
  });
  if (!billing.data) return null;
  const sub = billing.data;
  return (
    <section className="mx-auto my-8 max-w-2xl rounded-2xl border border-border bg-background p-5">
      <h2 className="text-lg font-semibold">Manage billing</h2>
      <p className="my-2 text-sm text-muted-foreground">
        {environment === "sandbox" ? "Test subscription · " : ""}
        {sub.retained_plan ?? sub.plan} · {sub.status}. Paid through{" "}
        {sub.current_period_end
          ? new Date(sub.current_period_end).toLocaleDateString()
          : "your current billing period"}
        .
      </p>
      {sub.cancel_at_period_end && (
        <p className="text-sm">
          Cancellation scheduled; paid access stays until the end of this month.
        </p>
      )}
      {sub.retained_plan && <p className="text-sm">{sub.plan} starts at your next renewal.</p>}
      {environment === "live" && (
        <p className="text-sm text-muted-foreground">
          New purchases and plan changes are paused. Cancel renewal or open the billing portal
          below.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={action.isPending}
          onClick={() => action.mutate("portal")}
        >
          Invoices and payment method
        </Button>
        {!sub.cancel_at_period_end &&
          ["active", "trialing", "past_due", "paused"].includes(sub.status) && (
            <>
              {sub.status === "active" && (
                <Button
                  variant="outline"
                  disabled={action.isPending || !!sub.retained_plan || environment === "live"}
                  onClick={() => action.mutate("preview")}
                >
                  {sub.plan === "premium" ? "Downgrade to Pro" : "Upgrade to Premium"}
                </Button>
              )}
              <Button
                variant="outline"
                disabled={action.isPending}
                onClick={() =>
                  setConfirmation({
                    message:
                      "Cancel renewal? You keep paid features until the end of your current month, then return to Free.",
                  })
                }
              >
                Cancel subscription
              </Button>
            </>
          )}
      </div>
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !action.isPending) setConfirmation(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Confirm billing change</DialogTitle>
          <DialogDescription>{confirmation?.message}</DialogDescription>
          <Button disabled={action.isPending} onClick={() => action.mutate("confirm")}>
            Confirm change
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
