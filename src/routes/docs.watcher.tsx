import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/watcher")({
  head: () => ({
    meta: [
      { title: "Watcher — Black Whole Docs" },
      {
        name: "description",
        content:
          "The Watcher monitors your site 24/7: tracks visitors, catches errors, auto-fixes what it can, and lets you ban abusive users.",
      },
      { property: "og:title", content: "Watcher — Black Whole Docs" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/watcher" }],
  }),
  component: WatcherDocs,
});

function WatcherDocs() {
  return (
    <article>
      <DocTitle kicker="Reference">Watcher</DocTitle>
      <Lead>
        The Watcher stays with your site around the clock. It tracks every visitor, catches errors
        the moment they happen, tries to fix them automatically, and alerts you about everything
        it finds.
      </Lead>

      <H2 id="monitoring">What it watches</H2>
      <UL>
        <li><strong>Errors</strong> — JavaScript errors, failed requests, and agent problems are logged with the page URL and details. Known issues get an automatic fix attempt.</li>
        <li><strong>Visitors</strong> — every visit is recorded (browser, device, location) whether or not the visitor signs in.</li>
        <li><strong>Suspicious activity</strong> — rapid-fire requests, error spam, and attack signatures raise a risk score; high-risk visitors are banned automatically.</li>
      </UL>

      <H2 id="alerts">Alerts</H2>
      <P>
        Every error triggers an email to the site owner and is queued for the AI agent, which
        investigates and fixes what it can without waiting for you. Repeat occurrences of the
        same error are grouped so your inbox isn't spammed.
      </P>

      <H2 id="alert-flow">What happens when an error occurs</H2>
      <P>
        An error sets off the same chain every time, with no setup needed on your side:
      </P>
      <UL>
        <li>The error is logged with the page URL and details — JavaScript errors, failed requests, and agent problems all land in the same record.</li>
        <li>An email goes to the site owner, and the error is queued for the AI agent.</li>
        <li>Repeat occurrences of the same error are grouped, so a problem that fires a hundred times arrives as one email, not a hundred.</li>
        <li>The agent investigates and fixes what it can without waiting for you.</li>
        <li>The Errors tab shows what broke, where, and whether the auto-fix worked.</li>
      </UL>

      <H2 id="example-storm">A worked example: an error storm</H2>
      <P>
        A deploy breaks the checkout button and every visitor who clicks it triggers the same
        error. Instead of a hundred emails, you get one: the repeats are grouped. The agent is
        queued on the same error, investigates the broken handler, and attempts a fix. When you
        open the Errors tab you see the error, the page it happened on, and whether the auto-fix
        worked — if it did not, the record is still there with the details, ready to hand to the
        agent as a follow-up.
      </P>

      <H2 id="risk-score">Reading the risk score</H2>
      <P>
        Every visitor carries a risk score in the Visitors tab, next to their IP, browser, device,
        and page views. The score rises on rapid-fire requests, error spam, and attack signatures.
        A high-risk visitor is banned automatically — you do not have to watch the tab for it. A
        low score does not mean the visitor is harmless, only that nothing in their behaviour so
        far has tripped the signals; the score is a triage aid, not a verdict.
      </P>

      <H2 id="admin">Admin panel</H2>
      <P>Open the Watcher section in your admin panel to see three tabs:</P>
      <UL>
        <li><strong>Visitors</strong> — full IP, browser, device, page views, and risk score. Signed-in visitors are badged; anonymous ones too.</li>
        <li><strong>Errors</strong> — what broke, where, and whether the auto-fix worked.</li>
        <li><strong>Bans</strong> — active bans with reasons and expiry.</li>
      </UL>

      <H2 id="banning">Banning a user</H2>
      <UL>
        <li>Click <strong>Ban</strong> on any visitor, enter a reason, and pick a duration (1 hour to permanent).</li>
        <li>Anonymous visitors are banned by IP; signed-in users can also be banned by account so changing IP doesn't help them.</li>
        <li>Banned visitors see a full-screen "Access Restricted" page with your reason, and get an email explaining the ban.</li>
        <li><strong>Unban</strong> anytime from the Bans tab.</li>
      </UL>

      <Note title="Privacy">
        IPs are hashed for storage and only shown in full to admins. Nothing in the Watcher is
        ever public.
      </Note>
    </article>
  );
}
