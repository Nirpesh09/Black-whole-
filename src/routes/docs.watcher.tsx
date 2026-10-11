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
