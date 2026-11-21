import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, OL, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/publishing")({
  head: () => ({
    meta: [
      { title: "Publishing your Black Whole site and syncing with GitHub" },
      {
        name: "description",
        content:
          "Publish a Black Whole build to a live address, connect a GitHub repository, push and pull changes, enable auto-sync, and deploy to your own hosting.",
      },
      { property: "og:title", content: "Publishing your Black Whole site and syncing with GitHub" },
      {
        property: "og:description",
        content: "Going live, GitHub sync, auto-sync, custom domains, and pre-launch checks.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/publishing" }],
  }),
  component: Publishing,
});

function Publishing() {
  return (
    <article>
      <DocTitle kicker="Guide">Publishing and GitHub</DocTitle>
      <Lead>
        A build is private until you publish it. Publishing gives the site a public address anyone
        can open, and connecting GitHub gives you the source code as an ordinary repository you can
        take anywhere. Neither step locks you in.
      </Lead>

      <H2 id="publish">Publishing</H2>
      <OL>
        <li>Open the project you want to put online.</li>
        <li>Press <strong>Publish</strong> at the top of the workspace.</li>
        <li>Confirm the project name — it becomes part of the public address.</li>
        <li>The site goes live and the link is shown to you immediately.</li>
      </OL>
      <P>
        Republishing after further edits is the same button. The public address stays the same; only
        the content behind it changes. Visitors always see the last version you published, never a
        half-finished edit you are still working through in the chat.
      </P>

      <H2 id="checks">Before you publish</H2>
      <UL>
        <li>Read every line of visible text. Generated copy is plausible but not always true.</li>
        <li>Check phone numbers, email addresses, opening hours, and prices against reality.</li>
        <li>Open the preview at phone width and confirm nothing overflows sideways.</li>
        <li>Click every link and button, including the ones in the footer.</li>
        <li>Confirm the page title and description read well — they are what search results show.</li>
      </UL>
      <Note title="Invented details">
        If you did not give the agent a phone number, an address, or opening hours, anything that
        appears in those places was generated as a placeholder. Replace it before you publish.
      </Note>

      <H2 id="github">Connecting GitHub</H2>
      <P>
        Connecting GitHub takes one click and an authorisation on GitHub's own screen. Black Whole never
        sees your GitHub password; it receives a token you can revoke at any time from your GitHub
        settings. Once connected, four actions are available in the workspace:
      </P>
      <Table
        head={["Action", "What it does"]}
        rows={[
          ["Connect", "Links a repository to this project, creating a new one if you prefer."],
          ["Push", "Sends the current build to the repository as a commit."],
          ["Pull", "Brings changes made outside Black Whole back into the project."],
          ["Auto-sync", "Pushes automatically after every successful build."],
        ]}
      />

      <H3>Why bother with GitHub</H3>
      <UL>
        <li>Full version history, so any change can be inspected or reverted.</li>
        <li>Edit in your own editor and pull the result back into Black Whole.</li>
        <li>Deploy through any host that reads a Git repository.</li>
        <li>A guarantee that the code is yours and portable, whatever happens to your Black Whole account.</li>
      </UL>

      <H2 id="own-hosting">Deploying to your own hosting</H2>
      <P>
        With the repository connected, point your hosting provider at it and let their build run.
        Most modern hosts detect the project type automatically. Set the same environment variables
        your build expects, and configure your custom domain in that host's dashboard — DNS for a
        domain you own is managed at your registrar, not inside Black Whole.
      </P>

      <H2 id="after">After launch</H2>
      <OL>
        <li>Submit the address to Google Search Console so pages start getting indexed.</li>
        <li>Check how the link previews when shared — the page title, description, and image are what appear.</li>
        <li>Keep publishing changes as you make them; there is no cost or limit on republishing.</li>
      </OL>
    </article>
  );
}
