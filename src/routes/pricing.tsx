import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { PageShell, Section } from "@/components/site/PageShell";
import { PricingShowcase } from "@/components/pricing/PricingShowcase";
import { PriceComparisonCharts } from "@/components/pricing/PriceComparisonCharts";
import { CardBillingPanel } from "@/components/premium/CardBillingPanel";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { WARP_PLANS } from "@/lib/plans";

const PAGE_URL = "https://blackwhole.online/pricing";
const summary =
  "Compare Black Whole Free, Pro and Premium. See included build credits, publishing options and monthly INR prices. Card subscriptions renew monthly; UPI purchases buy one month.";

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
      intro="Start on Free or choose more build capacity. Card plans renew monthly until cancelled. UPI buys one month once, without automatic renewal."
    >
      <Section title="Compare the plans">
        <PaymentTestModeBanner />
        <p role="status">
          New live paid checkout and plan changes are paused while payment fulfillment is verified.
          Free remains available, and existing card subscriptions can still be managed below.
        </p>
        <PricingShowcase />
        <CardBillingPanel />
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
      <Section title="Black Whole next to the big tools">
        <PriceComparisonCharts />
      </Section>
    </PageShell>
  );
}
