import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { PageShell, Section } from "@/components/site/PageShell";
import { WARP_PLANS } from "@/lib/plans";

const PAGE_URL = "https://blackwhole.online/pricing";
const summary =
  "Compare Black Whole Free, Pro and Premium. See included build credits, publishing options and the one-time INR prices for paid plans.";

const getPublicPrices = createServerFn({ method: "GET" }).handler(async () => {
  try {
    // Return the same two public prices as checkout, never server credentials or payment data.
    const { checkoutPlanAmount } = await import("@/lib/razorpay-pricing.server");
    const publicAmount = (amount: number) =>
      Number.isSafeInteger(amount) && amount > 0 ? amount : null;
    return {
      pro: publicAmount(checkoutPlanAmount("pro")),
      premium: publicAmount(checkoutPlanAmount("premium")),
    };
  } catch {
    return { pro: null, premium: null };
  }
});

export const Route = createFileRoute("/pricing")({
  loader: () => getPublicPrices(),
  head: () => ({
    meta: [
      { title: "Pricing — Black Whole" },
      { name: "description", content: summary },
      { property: "og:title", content: "Pricing — Black Whole" },
      { property: "og:description", content: summary },
      { property: "og:type", content: "website" },
      { property: "og:url", content: PAGE_URL },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: PricingSection,
});

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function PricingSection() {
  const prices = Route.useLoaderData();
  return (
    <PageShell
      eyebrow="Pricing"
      title="Black Whole plans and build credits"
      intro="Start on Free or choose more build capacity. Paid plans are a one-time INR payment for one month, not an auto-renewing subscription."
    >
      <Section title="Compare the plans">
        <div className="grid gap-4 sm:grid-cols-3">
          {WARP_PLANS.map((plan) => {
            const paid = plan.id === "pro" || plan.id === "premium";
            const amount =
              plan.id === "pro" ? prices.pro : plan.id === "premium" ? prices.premium : null;
            return (
              <article
                key={plan.id}
                className="flex flex-col rounded-xl border border-stone-200 bg-white p-5"
              >
                <h3 className="text-xl font-semibold">{plan.name}</h3>
                <p className="mt-2 text-lg font-semibold">
                  {!paid
                    ? "₹0"
                    : amount === null
                      ? "Price at checkout"
                      : rupees.format(amount / 100)}
                </p>
                <p className="mt-1 text-sm">
                  {paid ? "One payment for one month" : "No payment needed"}
                </p>
                <ul className="my-5 list-disc space-y-2 pl-5 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                <Link
                  to="/auth"
                  search={{ redirect: paid ? "/settings?section=billing" : undefined }}
                  className="mt-auto self-start font-semibold underline"
                >
                  {paid ? `See ${plan.name} in billing` : "Start on Free"}
                </Link>
              </article>
            );
          })}
        </div>
      </Section>
      <Section title="What to try before you pay">
        <p>
          Open the{" "}
          <Link to="/examples" className="underline">
            worked workshop example
          </Link>{" "}
          to filter a live timetable, edit the starter and export the HTML without an account. Use
          Free if you want to try generating your own project and publish on a Black Whole
          subdomain. Compare the paid plans if you need more credits or a custom domain.
        </p>
      </Section>
      <Section title="How credits and payments work">
        <p>
          Credits pay for work the agent runs. The{" "}
          <Link to="/docs/credits" className="underline">
            credit guide
          </Link>{" "}
          explains what counts as a build, how much different tasks use, and where to check the
          remaining balance. You can confirm the actual charge in account billing before paying.
          Read the{" "}
          <Link to="/refunds" className="underline">
            billing and refund policy
          </Link>{" "}
          if you need to understand refunds or a credit discrepancy.
        </p>
      </Section>
    </PageShell>
  );
}
