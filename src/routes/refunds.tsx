import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";

const PAGE_URL = "https://blackwhole.online/refunds";

export const Route = createFileRoute("/refunds")({
  head: () => ({
    meta: [
      { title: "Billing, credits and refunds — Black Whole" },
      {
        name: "description",
        content:
          "How Black Whole charges for Pro and Premium, what happens to unused build credits, how cancellations work when there is no subscription, and how to request a refund.",
      },
      { property: "og:title", content: "Billing, credits and refunds — Black Whole" },
      {
        property: "og:description",
        content:
          "One-time payments, no auto-renew, credits that do not expire, and how to request a refund.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
  }),
  component: RefundsPage,
});

function RefundsPage() {
  return (
    <PageShell
      eyebrow="Billing"
      title="Billing, credits and refunds"
      intro="What you are actually buying, when you are charged, and what to do if something goes wrong. Written to match how checkout works today rather than to sound reassuring."
      updated="23 November 2026"
    >
      <section style={{ maxWidth: 780, margin: "0 auto", padding: "0 20px 60px", fontSize: 16, lineHeight: 1.75 }}>
        <h2 style={{ fontSize: 22, marginTop: 8 }}>One-time payments, not subscriptions</h2>
        <p>
          Pro and Premium are bought as a one-month period at a fixed price. Checkout does not store a
          card for recurring billing and there is no automatic renewal, so nothing is charged again
          unless you choose to buy another period. The plan page shows the exact amount before you
          confirm, and the payment is completed by our payment processor rather than on this site.
        </p>

        <h2 style={{ fontSize: 22, marginTop: 28 }}>Build credits</h2>
        <p>
          Each plan includes a monthly allowance of build credits. A build consumes credits as the
          agent works; a longer build with more repair passes consumes more than a short one. Free
          includes 25 credits per month. Pro includes 300 and Premium includes 1,000.
        </p>
        <p>
          Top-up credits you buy separately do not expire and stay on the account until they are used.
          Credit balances are visible in the dashboard before you start a build, so you can see what a
          run will cost before committing to it.
        </p>

        <h2 style={{ fontSize: 22, marginTop: 28 }}>Cancelling</h2>
        <p>
          Because there is no subscription, there is nothing to cancel: a period simply ends and the
          account returns to the free allowance. Websites you have already published stay online. If
          you want a site taken down, use the delete option on the site or{" "}
          <Link to="/contact" style={{ color: "#F2532A" }}>contact support</Link> and we will remove it.
        </p>

        <h2 style={{ fontSize: 22, marginTop: 28 }}>Refund requests</h2>
        <p>
          If a payment failed to deliver what it should have, or you were charged twice, contact
          support with the account email and the date of the payment. Refund requests are reviewed
          individually; whether a refund is possible depends on how much of the purchased credit
          allowance has already been consumed, since credits are spent on compute as soon as a build
          runs. Requests are best made within seven days of the payment.
        </p>
        <p>
          We cannot refund credits that have already been spent on completed builds, and we cannot
          reverse a payment to a different account than the one that made it.
        </p>

        <h2 style={{ fontSize: 22, marginTop: 28 }}>Failed builds</h2>
        <p>
          A build that fails because of a platform error should not cost you the credits it consumed.
          If a run dies for a reason that is not your prompt, report it through the{" "}
          <Link to="/issue" style={{ color: "#F2532A" }}>issue report form</Link> with the project
          name, and the credits for that run are reviewed and returned where the failure was ours.
        </p>

        <h2 style={{ fontSize: 22, marginTop: 28 }}>Where to ask</h2>
        <p>
          Billing questions go through the <Link to="/contact" style={{ color: "#F2532A" }}>contact page</Link>.
          Include the account email and, if you have it, the payment reference. The{" "}
          <Link to="/terms" style={{ color: "#F2532A" }}>Terms of Service</Link> and{" "}
          <Link to="/privacy" style={{ color: "#F2532A" }}>Privacy Policy</Link> cover the rest.
        </p>
      </section>
    </PageShell>
  );
}
