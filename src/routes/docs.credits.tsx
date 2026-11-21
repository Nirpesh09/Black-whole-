import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/credits")({
  head: () => ({
    meta: [
      { title: "Black Whole build credits explained" },
      {
        name: "description",
        content:
          "How Black Whole billing works: every plan includes monthly build credits, runs are priced by the kind of work, failed runs are refunded automatically, and…",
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
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/credits" }],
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
        Ultra users — the Ultra plan, or staff — get a model picker in the prompt bar:{" "}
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
      <P>
        Need more Fable than the monthly $2? Buy <strong>Fable credit</strong> from the Buy
        credits section (see{" "}
        <a href="#buying-credits" className="font-medium text-[#B23A18] underline">
          Buying credits
        </a>{" "}
        below): 1 Fable credit is $1 of Fable use, added on top of the $2 base allowance for
        the current month. Bought Fable credit never expires — what you do not use carries
        into later months until Fable spend above the $2 base uses it up.
      </P>
      <Note title="Two honest limits">
        The Fable models run through a shared platform key with a $5 daily allowance across all
        users, so on a busy day Fable can run out before your $2 does — the agent then just
        continues on Auto. And the provider stores prompts and replies and may use chats for
        training, so never send passwords, keys, or personal details in a Fable run.
      </Note>

      <H2 id="buying-credits">Buying credits</H2>
      <P>
        Out of credits mid-month? Buy more from the Premium section, on the pricing page or
        in the upgrade popup. There are two kinds of credit, and you pick how much you want
        before you pay — the price is always shown first, and nothing is charged until you
        confirm in checkout. Buying credits never changes the agent by itself: picking no
        Fable model still means Auto, exactly as today.
      </P>
      <Table
        head={["Credit", "What 1 credit buys", "Who can buy it", "Never expires?"]}
        rows={[
          [
            "Normal credit",
            "1 build credit — questions, edits and builds, like your monthly allotment",
            "Premium and Ultra users",
            "Yes",
          ],
          [
            "Fable credit",
            "$1 of Fable use (Fable 5, 5.1 or 5.2), on top of the $2 monthly base",
            "Ultra users only",
            "Yes — unused bought credit carries over",
          ],
        ]}
      />
      <P>
        Normal credit is for Premium and Ultra users; Fable credit is only for Ultra users
        right now. If you cannot use a type, its Buy
        button is disabled with the reason shown — you will never see a buy button that
        does nothing.
      </P>
      <H3>Amounts — Level 1 is the highest</H3>
      <P>
        The amount selector has three levels. Level 1 is the highest amount; the default is
        Level 3 (2 credits).
      </P>
      <Table
        head={["Level", "Credits", "Normal price", "Fable price"]}
        rows={[
          ["Level 1", "10", "$0.33", "$10.00"],
          ["Level 2", "5", "$0.17", "$5.00"],
          ["Level 3 (default)", "2", "$0.07", "$2.00"],
        ]}
      />
      <P>
        Normal credit is priced at the standard top-up rate (150 build credits for $5).
        Fable credit is $1 per credit, so the default 2 credits is $2 — exactly the monthly
        Fable allowance. Indian payments go through Razorpay (UPI, cards, netbanking) and are
        charged in rupees at the same rates: Normal ₹1 per credit (₹2 / ₹5 / ₹10), Fable ₹90
        per $1 of Fable use (₹180 / ₹450 / ₹900).
      </P>
      <P>
        The older 150 build credits for $5 top-up is still there on the pricing page and the
        usage page — it is the same Normal credit, just a bigger pack.
      </P>
      <Note title="Fable credit and the shared daily key">
        Bought Fable credit is still subject to the shared platform key&rsquo;s $5 daily
        allowance across all users: on a busy day Fable can run out before your balance does,
        and the agent then just continues on Auto. Your bought balance itself is not lost —
        it stays for the next day. And the provider stores prompts and replies and may use
        chats for training, so never send passwords, keys, or personal details in a Fable run.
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
        Payments run through Razorpay first (UPI, cards, netbanking and wallets — your bank
        details are entered on Razorpay&rsquo;s own checkout page and stay with Razorpay), with
        Stripe as the fallback where Razorpay is not set up. Black Whole never receives or
        stores your card number. Your plan or credits update automatically when the payment
        is confirmed, usually within a few seconds.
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
