import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, P, OL, UL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/authentication")({
  head: () => ({
    meta: [
      { title: "Adding login to your site — Black Whole docs" },
      {
        name: "description",
        content:
          "How to give your generated site user accounts: ask the agent for sign-up and login, email and social options, protected pages, and how your site's users differ from your Black Whole account.",
      },
      { property: "og:title", content: "Adding login to your site — Black Whole docs" },
      {
        property: "og:description",
        content: "User accounts, protected pages, and account management for your generated site.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/authentication" }],
  }),
  component: Authentication,
});

function Authentication() {
  return (
    <article>
      <DocTitle kicker="Guide">Adding login to your site</DocTitle>
      <Lead>
        Many sites need accounts — members areas, dashboards, saved orders. You do not configure
        an auth system by hand: you describe what you want, and the agent builds real sign-up and
        login into your site.
      </Lead>

      <H2 id="ask">Asking for accounts</H2>
      <OL>
        <li>Tell the agent what accounts are for: "visitors can create an account and save their bookings."</li>
        <li>Say how people should sign in — email and password is the default; social sign-in can be added where your backend supports it.</li>
        <li>Say what is protected: "the dashboard is only visible after login."</li>
      </OL>
      <P>
        The agent creates the sign-up and login screens, the user store behind them, session
        handling, and the rules that keep protected pages closed to signed-out visitors. Passwords
        are handled by the backend's auth system — they are never stored as readable text.
      </P>

      <H2 id="manage">Managing your site's users</H2>
      <UL>
        <li>Ask the agent "how many users signed up this week?" — it can query the user store and report back.</li>
        <li>Admin views are just pages: ask for "an admin page only I can open that lists signups."</li>
        <li>Password reset and email confirmation flows are part of the build — ask if you want them styled differently.</li>
      </UL>

      <H2 id="difference">Your site's users are not Black Whole users</H2>
      <P>
        Your Black Whole account is how you sign in to build. Your site's users are accounts
        inside your project, stored in your project's backend, and they exist only there. Someone
        signing up on your site gets no access to your workspace, and deleting your site's test
        users never touches your Black Whole account.
      </P>
      <Note title="Start simple">
        Email and password with a reset flow covers most sites. Add social sign-in once real
        visitors ask for it — retrofitting it later is a normal agent request, not a rebuild.
      </Note>
    </article>
  );
}
