import { createFileRoute } from "@tanstack/react-router";
import {
  DocTitle,
  Lead,
  H2,
  P,
  Table,
  Callout,
  DocVideo,
} from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/showcase")({
  head: () => ({
    meta: [
      { title: "Showcase, templates, and starting points in Black Whole" },
      {
        name: "description",
        content:
          "Explore published creations, starter templates, and interaction patterns to begin your website, super agent, or game project.",
      },
      { property: "og:title", content: "Showcase, templates, and starting points in Black Whole" },
      {
        property: "og:description",
        content: "Discover public builds, starter skeletons, motion patterns, and how to choose the right starting point.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/showcase" }],
  }),
  component: Showcase,
});

function Showcase() {
  return (
    <article>
      <DocTitle kicker="Guide">Showcase and templates</DocTitle>
      <Lead>
        Starting from a blank prompt is optional. You can explore real projects built by other
        creators, pick a structured starting template, or select motion effects before writing your
        first instruction.
      </Lead>

      <DocVideo
        src="/docs/video/showcase-demo.mp4"
        poster="/docs/video/showcase-demo.jpg"
        title="Browsing the showcase and templates"
        caption="See how published sites, starter templates, and animation libraries help launch your next build."
      />

      <H2 id="showcase">The showcase</H2>
      <P>
        The public gallery at /showcase features real websites and games that creators have built
        and published using Black Whole. When creators publish their finished projects, their work
        can appear in this public collection.
      </P>
      <P>
        Browsing the showcase gives you a clear view of what the AI builder, super agent, and games
        engine can actually produce before you begin your own project. You can inspect live layouts,
        test interactive features, and get concrete ideas for your own builds.
      </P>

      <H2 id="templates">Templates</H2>
      <P>
        The starting-point gallery at /templates provides pre-built foundations for websites,
        agents, and interactive applications. A template gives the agent a working skeleton with
        page structure and core sections already in place.
      </P>
      <P>
        Use a template when you want the first build to land closer to what you pictured without
        having to describe basic layouts from scratch. Use an empty prompt when you have a unique
        concept or want the agent to design a completely original structure from the ground up.
      </P>

      <H2 id="animations">Animations</H2>
      <P>
        The library at /animations contains ready motion and interaction patterns that you can
        ask the agent to apply directly to your project.
      </P>
      <P>
        Choosing patterns from this library keeps motion consistent across your pages instead of having the
        agent invent different transition styles for every build step. You can reference specific
        animation styles to maintain a clean visual feel throughout your application.
      </P>

      <H2 id="choosing">Choosing a starting point</H2>
      <P>
        Select the approach that fits your project goals and how much initial structure you want to
        provide:
      </P>
      <Table
        head={["Starting point", "Best when", "What you get"]}
        rows={[
          [
            "An empty prompt",
            "You have a custom idea and want complete freedom from the start.",
            "A flexible first draft based entirely on your initial prompt text.",
          ],
          [
            "A template",
            "You want a proven structure for a standard site, agent, or game.",
            "A working skeleton with predefined layout blocks and page sections.",
          ],
          [
            "A showcase piece you remix",
            "You find an existing build in /showcase that closely matches your vision.",
            "A copy of the published project structure that you can modify and customize.",
          ],
          [
            "A template plus a reference site",
            "You need structural reliability combined with design cues from a specific URL.",
            "A structured layout baseline enhanced with styling and content inspired by the reference site.",
          ],
        ]}
      />

      <Callout tone="info" title="Ownership of generated code">
        Templates and showcase pieces serve as starting points for your project. The resulting output
        is your own original code that you fully own, export, and host wherever you choose.
      </Callout>
    </article>
  );
}
