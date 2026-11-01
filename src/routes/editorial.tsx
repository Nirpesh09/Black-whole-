import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, Section, P } from "@/components/site/PageShell";

const URL = "https://blackwhole.online/editorial";

export const Route = createFileRoute("/editorial")({
  head: () => ({
    meta: [
      { title: "Editorial policy — Black Whole" },
      {
        name: "description",
        content:
          "Who writes Black Whole's articles, how each piece is tested before publication, how AI assistance is used, and how to report an error so it gets corrected.",
      },
      { property: "og:title", content: "Editorial policy — Black Whole" },
      {
        property: "og:description",
        content:
          "How Black Whole researches, tests, writes and corrects its published articles.",
      },
      { property: "og:url", content: URL },
      { property: "og:type", content: "article" },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: EditorialPage,
});

function EditorialPage() {
  return (
    <PageShell
      eyebrow="Editorial"
      title="How this site is written and checked"
      intro="Every article on Black Whole describes work we did ourselves: builds we ran, exports we inspected, failures we had to diagnose. This page explains who writes the site, what testing stands behind each claim, how AI assistance is used, and how to get something corrected."
      updated="1 November 2026"
    >
      <Section title="Who writes the articles">
        <p>
          The blog and guides are written by Nirpesh, the founder of Black Whole. The
          product is built by the same person who writes about it, which is why the
          articles talk about specific exports, bundle sizes, build logs and error
          messages instead of abstract advice.
        </p>
        <p>
          Over the past year that has meant shipping a website builder that plans a
          project, writes real files, verifies its own output and publishes, a game
          agent that ships playable browser games, and a general agent that works from
          project files. The failures in that work, not the marketing, are what the
          articles document. You can read more about the company on the{" "}
          <Link to="/about" className="font-semibold underline" style={{ color: P.orange }}>
            about page
          </Link>
          .
        </p>
      </Section>

      <Section title="What testing stands behind a published claim">
        <p>
          An article is only published once the thing it describes has been run on a
          real machine. When we quote a number, it came from a command we executed:
          file sizes from an actual export directory, exit codes from an actual build,
          the exact wording of an error from the terminal that produced it.
        </p>
        <p>
          Where a result depends on the environment, we say so. A WebGL export that
          works on a normal browser cannot be visually verified inside a sandbox
          without WebGL2, and we write that limitation down rather than implying a
          screenshot was taken. Where something is a judgement rather than a
          measurement, it is written as a judgement.
        </p>
      </Section>

      <Section title="Rules we hold ourselves to">
        <ul className="ml-5 list-disc space-y-2">
          <li>No invented statistics, survey figures, study dates or customer quotes. If a number was not measured, it is not written.</li>
          <li>No fabricated case studies. Examples come from our own builds or are clearly described as hypothetical.</li>
          <li>No claim that a platform will approve, rank or pay out, because nobody outside that platform can promise it.</li>
          <li>Steps are written in the order they were actually performed, including the parts that failed first.</li>
          <li>Product limitations are stated in the same article that describes the feature, not buried in a footnote.</li>
        </ul>
      </Section>

      <Section title="How AI assistance is used">
        <p>
          Black Whole is an AI product, so it would be odd to pretend AI plays no part
          in the writing. Drafts are sometimes assembled with the help of AI tooling.
          Every article is then checked against the source of the claim: the terminal
          output, the file listing, the build log, or the platform screen it came from.
          Anything that cannot be checked is cut.
        </p>
        <p>
          The rule we apply is simple. An AI may help us phrase a paragraph, but it
          does not get to invent a fact, and it does not get to make a number up to
          make a paragraph read better. When an article is heavily rewritten by hand
          after drafting, that is normal and not something we consider worth flagging.
        </p>
      </Section>

      <Section title="Corrections and updates">
        <p>
          Articles carry an updated date. It changes when the substance changes, not
          when the page is reformatted. If a product change makes an article wrong, the
          article is corrected or marked as historical rather than left to mislead
          readers who find it later.
        </p>
        <p>
          If you find an error, send it through the{" "}
          <Link to="/contact" className="font-semibold underline" style={{ color: P.orange }}>
            contact page
          </Link>{" "}
          with the URL and the sentence you believe is wrong. Corrections with a
          specific source get priority. We would rather be corrected than be quoted.
        </p>
      </Section>

      <Section title="Advertising and independence">
        <p>
          Black Whole is a commercial product. Some pages carry advertising, and the
          site may earn from ads shown next to editorial content. Sponsorship never
          buys a favourable review, and no advertiser sees an article before it is
          published.
        </p>
        <p>
          Comparisons on this site include products we compete with. Where we have
          tested an alternative, the article says what was tested and when. Where we
          have not, we say that too. Our{" "}
          <Link to="/adsense-policy" className="font-semibold underline" style={{ color: P.orange }}>
            advertising policy
          </Link>{" "}
          covers how ad placements are handled, and the{" "}
          <Link to="/privacy" className="font-semibold underline" style={{ color: P.orange }}>
            privacy policy
          </Link>{" "}
          covers what is collected when ads load.
        </p>
      </Section>

      <Section title="Topics this site covers">
        <p>
          Black Whole writes about a narrow set of things: building websites with AI,
          writing briefs that models can act on, verifying generated code before it
          ships, running agents against real projects, exporting browser games to the
          web, and the practical details of hosting what comes out. Articles outside
          that focus are not published here, because a site that writes about
          everything is usually trusted for nothing.
        </p>
      </Section>
    </PageShell>
  );
}
