import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/credits")({
  head: () => ({
    meta: [
      { title: "Black Whole plans and deep-reasoning runs explained" },
      {
        name: "description",
        content:
          "How Black Whole billing works: standard builds are not metered — Free builds on your own key, Pro is hosted and included — and only deep-reasoning runs are metered for Premium.",
      },
      { property: "og:title", content: "Black Whole plans and deep-reasoning runs explained" },
      {
        property: "og:description",
        content: "No credit meter for standard builds — only deep-reasoning runs are metered, for Premium.",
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
      <DocTitle kicker="Reference">Plans and deep-reasoning runs</DocTitle>
      <Lead>
        Standard builds are not metered. On the Free plan you build with your own connected provider
        key; on Pro, hosted building is included in the plan. The only metered resource
        is the deep-reasoning run — a build with the deepest reasoning Black Whole offers, included
        with the Premium plan.
      </Lead>

      <H2 id="costs">What each action costs</H2>
      <Table
        head={["Action", "Cost", "Notes"]}
        rows={[
          ["Conversation", "Free", "Questions, clarifications, and discussion are always free."],
          ["Plan", "Free", "A full written plan you approve before any files are written."],
          ["Build or edit", "Free", "One pass of file generation — on your key (Free) or hosted (Pro+)."],
          ["Full site generation", "Free", "A multi-page build from scratch."],
          ["Deep-reasoning build", "1 deep run", "The deepest reasoning Black Whole offers, included with Premium."],
        ]}
      />
      <P>
        A failed deep-reasoning build does not consume a run. If a build stops with an error, the run is
        returned — you only spend a run on work that produced a result.
      </P>

      <H2 id="free">The free plan</H2>
      <P>
        Free accounts build with their own connected provider key, with no meter and nothing to run
        out of. You pay your provider directly for the tokens you use.
      </P>
      <UL>
        <li>Connect your own key in Settings → AI Providers and build as much as you like.</li>
        <li>Conversation, clarification, and previewing are always free.</li>
        <li>3 websites and publishing to a Black Whole subdomain.</li>
      </UL>

      <H2 id="pro">What Pro unlocks</H2>
      <UL>
        <li><strong>Hosted building</strong> — no provider account needed.</li>
        <li><strong>Highest-effort building</strong> — for complex multi-page work.</li>
        <li><strong>No credit meter</strong> — hosted builds are included in the plan.</li>
        <li><strong>Priority processing</strong> when the platform is busy.</li>
        <li><strong>The Black Whole Agent</strong>, for automations that run without you sitting there.</li>
      </UL>
      <Note title="Deep-reasoning runs and the Premium plan">
        Deep reasoning is expensive to run, so it is metered: Premium includes 2 deep-reasoning runs a
        month, and you can top up 3 extra runs for $5 whenever you need them. Invite a friend and
        you both get a free deep-reasoning run. See{" "}
        <Link to="/docs/api-keys" className="font-medium text-[#B23A18] underline">
          Connecting your API key
        </Link>
        {" "}or the{" "}
        <Link to="/pricing" className="font-medium text-[#B23A18] underline">
          pricing page
        </Link>
        .
      </Note>

      <H2 id="billing">Billing</H2>
      <P>
        Payments run through Stripe. Black Whole never receives or stores your card number — the card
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
        Standard builds have no meter, so there is no balance to watch. Premium members can see
        their remaining deep-reasoning runs and their history on the usage page. If you build with your own
        key, your provider's own dashboard is the source of truth for token usage.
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
