import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/prompting")({
  head: () => ({
    meta: [
      { title: "Writing good prompts for the Black Whole builder" },
      {
        name: "description",
        content:
          "How to describe a website so the AI builds what you pictured: structure, tone, reference links, and the corrections that work best when iterating.",
      },
      { property: "og:title", content: "Writing good prompts for the Black Whole builder" },
      {
        property: "og:description",
        content: "Practical prompt patterns, worked examples, and correction phrasing that works.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/prompting" }],
  }),
  component: Prompting,
});

function Prompting() {
  return (
    <article>
      <DocTitle kicker="Guide">Writing good prompts</DocTitle>
      <Lead>
        The prompt is the brief. A vague brief produces a generic site, and no amount of model
        power fixes that. This page covers the four things worth stating explicitly, the things you
        can safely leave out, and how to phrase corrections once a build exists.
      </Lead>

      <H2 id="four">The four things worth stating</H2>
      <Table
        head={["Element", "Why it matters", "Example"]}
        rows={[
          ["What it is", "Decides the whole page structure.", "A booking page for a mobile dog groomer"],
          ["Who it is for", "Sets vocabulary, reading level, and proof points.", "Busy pet owners in south London"],
          ["The one action", "Everything on the page is arranged around it.", "Get them to request a slot by phone or form"],
          ["The feel", "Chooses palette, type, spacing, and imagery.", "Friendly and clean, not clinical"],
        ]}
      />
      <P>
        Say those four things in ordinary sentences and you have a strong prompt. Anything beyond
        that is refinement, and refinement is usually better done against a real preview.
      </P>

      <H2 id="examples">Weak versus strong prompts</H2>
      <H3>Weak</H3>
      <P>
        <em>"Make me a nice website for my business."</em> Nothing here constrains the outcome, so
        the agent has to invent the business, the audience, and the goal. You will get a competent
        page about nothing in particular.
      </P>
      <H3>Strong</H3>
      <P>
        <em>
          "A landing page for Northline Roofing, a family firm in Leeds doing flat-roof repairs and
          full replacements. Visitors are homeowners with a leak who want someone out this week.
          Main action: call the number or send the form. Include a short 'how our quotes work'
          section, three customer quotes, and the areas we cover. Straightforward and reassuring —
          no stock-photo gloss."
        </em>
      </P>
      <P>
        That prompt names the business, the audience, the urgency, the action, the required
        sections, and the tone. The agent has enough to build something specific on the first pass.
      </P>

      <H2 id="references">Using reference links</H2>
      <P>
        Paste a URL and the agent will open the page, screenshot it, and read it before building.
        The link is highlighted in your message so you can see it was recognised. This is the most
        reliable way to communicate a look you like, and it also works for pulling in real
        information — an existing about page, a menu, a price list.
      </P>
      <Note title="What the agent will not do">
        It will not copy a site wholesale. It reads a reference for structure, tone, and facts, then
        writes original content and styling. If a page cannot be reached, you are told so rather
        than given an invented summary of it.
      </Note>

      <H2 id="leave-out">What you can leave out</H2>
      <UL>
        <li>
          <strong>Exact colour codes.</strong> Describe the mood — warm and earthy, cold and
          technical — unless you have brand colours that must be matched.
        </li>
        <li>
          <strong>Layout instructions.</strong> "Three columns with a 24px gap" is harder to get
          right in a prompt than "three cards side by side" after seeing the first draft.
        </li>
        <li>
          <strong>Technical stack.</strong> The build target is fixed; naming frameworks in the
          prompt has no effect.
        </li>
        <li>
          <strong>Filler.</strong> "Please make it amazing and modern and beautiful" adds no
          information the agent can act on.
        </li>
      </UL>

      <H2 id="corrections">Phrasing corrections</H2>
      <P>
        Once a build exists, corrections beat rewrites. Point at one thing, say what is wrong, and
        say what it should be instead. The agent edits the existing files rather than regenerating
        the site, so everything you already liked stays put.
      </P>
      <Table
        head={["Instead of", "Say"]}
        rows={[
          ["Rebuild it, I don't like it", "The hero is too busy — one headline, one line of text, one button"],
          ["Make it better on mobile", "On phones the pricing cards should stack instead of scrolling sideways"],
          ["Add more content", "Add an FAQ with six questions about delivery times and returns"],
          ["Wrong colours", "Swap the blue for a deep olive green and keep everything else"],
        ]}
      />

      <H2 id="long">Long or multi-page briefs</H2>
      <P>
        For a site with several pages, list the pages and one line about each rather than writing
        paragraphs about all of them. The agent expands each line into a full page and keeps the
        navigation, header, and footer consistent across them. If a page needs specific content you
        already have, paste it in — real copy always beats generated copy.
      </P>
    </article>
  );
}
