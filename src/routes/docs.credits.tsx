import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/credits")({
  head: () => ({
    meta: [
      { title: "Black Whole build credits explained" },
      {
        name: "description",
        content:
          "How Black Whole billing works: every plan includes monthly build credits, runs are priced by the kind of work, failed runs are refunded automatically, and top-ups never expire.",
      },
      { property: "og:title", content: "Black Whole build credits explained" },
      {
        property: "og:description",
        content:
          "Monthly build credits on every plan, priced by the work — questions and edits 1, builds 2, deep builds 4. Failed runs are refunded.",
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
      <DocTitle kicker="Reference">Build credits</DocTitle>
      <Lead>
        Every plan — including Free — builds on Black Whole&rsquo;s own capacity, with no API key
        and no card required. Work is charged in build credits, priced by the kind of run, and
        each plan includes a monthly allotment. You never choose or see a model: Black Whole
        routes every prompt to the right capacity behind the scenes.
      </Lead>

      <H2 id="costs">What each run costs</H2>
      <Table
        head={["Run", "Cost", "Notes"]}
        rows={[
          ["Question", "1 credit", "Asking about your project, an explanation, a plan."],
          ["Edit", "1 credit", "A focused change to an existing project."],
          ["Build", "2 credits", "A new site or a substantial build."],
          ["Game build", "2 credits", "Building or extending a game project."],
          ["Deep build", "4 credits", "The deepest reasoning, for the hardest work."],
        ]}
      />
      <P>
        Credits are reserved when a run starts and settled when it completes. If a run fails,
        the reservation is refunded automatically — you only ever pay for work that produced a
        result. Pausing and resuming a run never charges twice.
      </P>

      <H2 id="plans">Monthly allotments</H2>
      <Table
        head={["Plan", "Build credits / month", "Price"]}
        rows={[
          ["Free", "25", "$0"],
          ["Pro", "300", "$9 / month"],
          ["Premium", "1,000", "$14 / month"],
        ]}
      />
      <P>
        On the 1st of each month your balance tops up to your plan&rsquo;s allotment if it is
        below it. Credits you bought or earned are never taken away by the refresh — a balance
        above the allotment simply carries over.
      </P>

      <H2 id="fable">Fable models (Ultra)</H2>
      <P>
        Premium users get Ultra access, which includes a model picker in the prompt bar:{" "}
        <strong>Auto</strong> (the normal agent — the backend picks the model silently, as
        always), <strong>Fable 5</strong>, <strong>Fable 5.1</strong> and <strong>Fable 5.2</strong>.
        Fable is the most advanced set of models available to Ultra users. Picking a Fable model
        routes that conversation or build through it; picking nothing keeps the agent exactly as
        it is today.
      </P>
      <P>
        Each Ultra user gets about <strong>$2 of Fable use per calendar month</strong>. When the
        limit is reached, the picker is disabled with a plain note and the agent continues on
        Auto — nothing else changes. The $2 figure is an estimate from the tokens a reply uses,
        not a metered bill.
      </P>
      <Note title="Two honest limits">
        The Fable models run through a shared platform key with a $5 daily allowance across all
        users, so on a busy day Fable can run out before your $2 does — the agent then just
        continues on Auto. And the provider stores prompts and replies and may use chats for
        training, so never send passwords, keys, or personal details in a Fable run.
      </Note>

      <H2 id="topups">Top-ups</H2>
      <P>
        Out of credits mid-month? Top up 150 build credits for $5 from the usage page. Top-ups
        are one-time payments, land immediately, and never expire.
      </P>

      <Note title="Which capacity serves a run?">
        Black Whole picks it automatically from your prompt — a quick question and a full build
        don&rsquo;t need the same capacity. The choice is ours to manage, so the price of a run
        depends only on the kind of work, never on what happened to serve it.
      </Note>

      <H2 id="billing">Billing</H2>
      <P>
        Payments run through Stripe. Black Whole never receives or stores your card number — the
        card details are entered on Stripe&rsquo;s own payment page and stay with Stripe. Your
        plan updates automatically when Stripe confirms the payment, usually within a few
        seconds.
      </P>
      <H3>Cancelling</H3>
      <P>
        Cancel at any time from your account settings. Paid features stay available until the
        end of the period you have already paid for, then the account returns to the free plan.
        Your projects, files, and published sites are not deleted when you downgrade, and
        topped-up credits stay yours.
      </P>

      <H2 id="usage">Checking your usage</H2>
      <P>
        Your balance sits next to the prompt bar in every workspace, and the{" "}
        <Link to="/usage" className="font-medium text-[#B23A18] underline">
          usage page
        </Link>{" "}
        shows the full picture: balance, your plan&rsquo;s allotment, the next refresh date, and
        recent activity. Current prices are listed on the{" "}
        <Link to="/pricing" className="font-medium text-[#B23A18] underline">
          pricing page
        </Link>
        .
      </P>
    </article>
  );
}
