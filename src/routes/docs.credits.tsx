import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/credits")({
  head: () => ({
    meta: [
      { title: "Black Hole credits and plans explained" },
      {
        name: "description",
        content:
          "What a Black Hole credit is, what each action costs, how the daily free allowance works, what Pro unlocks, and how billing and cancellation are handled.",
      },
      { property: "og:title", content: "Black Hole credits and plans explained" },
      {
        property: "og:description",
        content: "Credit costs per action, the daily allowance, what Pro unlocks, and billing.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Credits,
});

function Credits() {
  return (
    <article>
      <DocTitle kicker="Reference">Credits and plans</DocTitle>
      <Lead>
        Credits measure the work Black Hole does on your behalf using its own hosted models. Actions that
        cost real compute cost credits; conversation does not. If you build with your own provider
        key, credits are not consumed at all — you pay your provider directly instead.
      </Lead>

      <H2 id="costs">What each action costs</H2>
      <Table
        head={["Action", "Credits", "Notes"]}
        rows={[
          ["Conversation", "0", "Questions, clarifications, and discussion are always free."],
          ["Plan", "2", "A full written plan you approve before any files are written."],
          ["Build or edit", "1", "One pass of file generation, however many files it touches."],
          ["Full site generation", "3", "A multi-page build from scratch."],
          ["Web research", "1", "Opening, screenshotting, and reading a page you linked."],
        ]}
      />
      <P>
        A failed action does not consume credits. If a build stops with an error, the credit is not
        taken — you are only charged for work that produced a result.
      </P>

      <H2 id="free">The free plan</H2>
      <P>
        Free accounts get a daily credit allowance that refreshes every day, plus unlimited use of
        the builder with their own provider key. The allowance is sized for trying Black Hole out and for
        light ongoing use: enough to plan and build a small site, not enough to run an agency on.
      </P>
      <UL>
        <li>Daily credits reset automatically; unused credits do not roll over.</li>
        <li>Conversation, clarification, and previewing never touch the allowance.</li>
        <li>Connecting your own key removes the ceiling entirely for building.</li>
      </UL>

      <H2 id="pro">What Pro unlocks</H2>
      <UL>
        <li><strong>Hosted Power mode</strong> — Black Hole's own model chain, no provider account needed.</li>
        <li><strong>Hosted Max mode</strong> — the highest-effort chain, for complex multi-page work.</li>
        <li><strong>A far larger credit allowance</strong>, sized for daily professional use.</li>
        <li><strong>Priority processing</strong> when the platform is busy.</li>
        <li><strong>The Black Hole Agent</strong>, for automations that run without you sitting there.</li>
      </UL>
      <Note title="Free accounts and hosted modes">
        Power and Max run on models Black Hole pays for, so they are Pro-only. Free accounts get the same
        builder, the same pipeline, and the same UI — they just route the model calls through their
        own key. See{" "}
        <Link to="/docs/api-keys" className="font-medium text-[#B23A18] underline">
          Connecting your API key
        </Link>
        .
      </Note>

      <H2 id="billing">Billing</H2>
      <P>
        Payments run through Stripe. Black Hole never receives or stores your card number — the card
        details are entered on Stripe's own payment page and stay with Stripe. Your Pro status is
        updated automatically when Stripe confirms the payment, usually within a few seconds.
      </P>
      <H3>Cancelling</H3>
      <P>
        Cancel at any time from your account settings. Pro features stay available until the end of
        the period you have already paid for, then the account returns to the free plan. Your
        projects, files, and published sites are not deleted when you downgrade.
      </P>

      <H2 id="usage">Checking your usage</H2>
      <P>
        The usage page shows your current balance, the daily allowance, and a history of what each
        action cost. If you build with your own key, that page also shows the usage Black Hole recorded
        per connection so you can reconcile it against your provider's own dashboard.
      </P>
      <P>
        Current prices are listed on the{" "}
        <Link to="/pricing" className="font-medium text-[#B23A18] underline">
          pricing page
        </Link>
        .
      </P>
    </article>
  );
}
