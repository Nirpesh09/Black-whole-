import { createFileRoute } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Callout, Code } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/publicity")({
  head: () => ({
    meta: [
      { title: "Publicity and Press Kit: Black Whole Documentation" },
      {
        name: "description",
        content:
          "Official press release, team facts, directory distribution plan, launch copy templates, and outreach guidelines for Black Whole.",
      },
      { property: "og:title", content: "Publicity and Press Kit: Black Whole Documentation" },
      {
        property: "og:description",
        content:
          "Launch article, boilerplate facts, distribution channels, and press materials for Black Whole.",
      },
      { property: "og:url", content: "https://blackwhole.online/docs/publicity" },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/publicity" }],
  }),
  component: Publicity,
});

function Publicity() {
  return (
    <article>
      <DocTitle kicker="Press & Distribution">Publicity and launch guide</DocTitle>
      <Lead>
        This document serves as the team launch manual. It includes the official press release, key facts for journalists, channel distribution plan, copy templates, and outreach guidelines.
      </Lead>

      <H2 id="launch-article">The launch article</H2>
      <P>
        You can use this complete press piece for media pitches, blog publications, and launch announcements. It covers the core platform vision, differentiators, and project background.
      </P>
      <div className="my-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <h3 className="mb-4 font-display text-xl font-bold text-foreground">
          Black Whole puts a website builder, an AI agent, and a game studio in one place
        </h3>
        <P>
          Online: Web development platform Black Whole has officially launched blackwhole.online, introducing a unified workspace that combines an AI website builder, an intelligent super agent assistant, and an interactive game studio into a single integrated platform. Designed for creators, software developers, entrepreneurs, and digital agencies, the system allows users to transform plain-language descriptions into fully functional web applications, automated workflows, and playable browser games without switching between disconnected applications.
        </P>
        <P>
          Traditional software creation often requires managing multiple specialized tools, including code editors, generative chat interfaces, design applications, and game engines. Black Whole eliminates this fragmented workflow by bringing all three disciplines into one continuous operating environment. Users can prompt the platform to construct a multi-page web application, delegate complex multi-step reasoning tasks to the super agent assistant, and build custom browser games within the same workspace. Every asset is generated in real time, allowing users to inspect written code, track background activity logs, and interact with live site previews side by side.
        </P>
        <P>
          A foundational pillar of Black Whole is complete source code transparency and ownership. Unlike closed proprietary site builders that lock projects inside proprietary hosting environments, Black Whole grants users full control over their generated source files. Projects can be exported as standard codebases, synchronized directly with GitHub repositories, and hosted on any server infrastructure. Furthermore, the platform is honest about what a build costs: a free account carries a monthly allowance that covers real work, and a Pro subscription adds more headroom plus the hosted Power and Max modes for heavier projects.
        </P>
        <P>
          Quality control in generative software frequently suffers from silent errors, missing assets, or broken layouts that require tedious manual debugging. Black Whole addresses this challenge through an internal self-verification loop embedded directly into every generation request. Before the super agent presents a finished build to the user, it actively inspects the generated code, checks structural integrity, verifies internal navigation links, and tests for layout inconsistencies. If the agent detects an issue during this review pass, it automatically repairs the code before marking the task complete, ensuring that delivered previews are functional and reliable.
        </P>
        <P>
          The integrated game studio enables users to construct light, browser-native games and interactive simulations directly from natural language prompts. Instead of requiring complex engine installations or heavy desktop exports, games built with Black Whole compile into standard web technologies that run smoothly in any modern browser. Published games are instantly playable by anyone on desktop or mobile devices, opening new opportunities for marketing campaigns, educational tools, portfolio projects, and indie game distribution without technical barriers.
        </P>
        <P>
          By combining automated web building, agentic problem solving, and instant game deployment, Black Whole establishes a comprehensive ecosystem for digital creation. The platform bridges the gap between conceptual ideas and published software, giving creators of all skill levels the tools required to build, test, and share modern web projects rapidly.
        </P>
        <P>
          About Black Whole: Black Whole (blackwhole.online) is an all-in-one web creation platform that integrates an AI website builder, super agent assistant, and browser game studio. Developed to empower creators, developers, and businesses, Black Whole delivers full source code ownership, automated self-verification, and seamless web publishing. For more information, media inquiries, or to experience the platform, visit blackwhole.online.
        </P>
      </div>

      <H2 id="boilerplate-facts">Boilerplate and facts</H2>
      <P>
        Quick reference facts for journalists, reviewers, and directory listings.
      </P>
      <Table
        head={["Fact", "Details"]}
        rows={[
          ["Product Name", "Black Whole"],
          ["Website", "blackwhole.online"],
          ["What it is", "3-in-1 web platform combining an AI website builder, super agent assistant, and game studio."],
          ["Category", "AI Web Development, Developer Tools, AI Productivity"],
          ["Availability", "Publicly available worldwide at blackwhole.online"],
          ["Pricing Model", "Free to start, with a monthly credit allowance and the full editor. Pro adds more credits and hosted Power and Max modes."],
          ["Platforms", "Web browser (desktop and mobile responsive)"],
          ["Key Features", "Full source code ownership, self-verifying agent pipeline, instant browser game publishing"],
          ["Contact", "press@blackwhole.online"],
        ]}
      />

      <Callout tone="info" title="Distribution plan and coverage note">
        The listing directory matrix below represents our outreach strategy and publishing roadmap, not a log of completed submissions. Note that Wikipedia requires independent third-party coverage from major media outlets before an article can be accepted.
      </Callout>

      <H2 id="where-to-publish">Where to publish</H2>
      <P>
        Target communities and directories for platform launches and ongoing publicity.
      </P>
      <Table
        head={["Channel", "What to post", "Status"]}
        rows={[
          ["Reddit (r/SideProject)", "Self-post sharing the 3-in-1 web platform vision, technical architecture, and free BYOK model.", "Planned"],
          ["Reddit (r/webdev)", "Technical breakdown of the build pipeline, self-verification agent, and code export.", "Planned"],
          ["Reddit (r/InternetIsBeautiful)", "Showcase of prompt-to-live website generation and instant browser game playability.", "Planned"],
          ["Reddit (r/indiegames)", "Demonstration of natural language game creation and zero-install web playability.", "Planned"],
          ["Hacker News", "Show HN submission explaining self-verifying code generation and open code export.", "Planned"],
          ["Product Hunt", "Product launch featuring video walkthrough, maker comment, and detailed feature list.", "Scheduled"],
          ["Wikipedia", "Independent encyclopedic article detailing platform origin, tech stack, and impact.", "Needs coverage"],
          ["Tool Directories", "Submissions to There's An AI For That, Futurepedia, AlternativeTo, and AI directories.", "Planned"],
          ["Dev Communities", "Technical articles on Dev.to, Hashnode, and Indie Hackers focusing on build pipelines.", "Planned"],
        ]}
      />

      <H2 id="draft-posts">Draft posts</H2>
      <P>
        Ready-to-paste copy templates for outreach across launch platforms.
      </P>

      <H3>Reddit self-post</H3>
      <Code>
        {`Title: We built a 3-in-1 tool that puts a website builder, AI agent, and game studio in one place (you own all code)\n\nHey r/SideProject, we built Black Whole (blackwhole.online). It is a web creation platform where you can build websites, run a super agent for complex tasks, and create browser games from text prompts.\n\nKey details:\n1. You own 100% of the generated code and can sync to GitHub or host anywhere.\n2. The agent verifies output before marking completed.\n3. Published games run natively in any browser.\n4. Free to start, with a monthly allowance that covers real builds.\n\nWe would love your feedback!`}
      </Code>

      <H3>Hacker News Show HN line</H3>
      <Code>
        {`Show HN: Black Whole: 3-in-1 AI website builder, super agent, and browser game studio`}
      </Code>

      <H3>Product Hunt tagline and first comment</H3>
      <Code>
        {`Tagline: AI website builder, super agent assistant, and browser game studio in one place\n\nFirst Comment:\nHi Product Hunt! We built Black Whole because web creation tools are too fragmented. Instead of juggling AI chats, page builders, and game engines, Black Whole unifies everything into a single workspace.\n\nYou get full source code export, automated self-verification before completion, instant browser game playability, and a free tier that actually covers real builds. We would love to hear what you build with it!`}
      </Code>

      <H3>Directory blurb</H3>
      <Code>
        {`Black Whole is a 3-in-1 web creation platform combining an AI website builder, super agent assistant, and browser game studio with full code ownership and self-verifying generation.`}
      </Code>

      <H2 id="house-rules">House rules for outreach</H2>
      <P>
        Standing rules for team members when sharing Black Whole on public channels.
      </P>
      <UL>
        <li>Never engage in vote manipulation, artificial boosting, or voting groups.</li>
        <li>Follow each community's rules regarding self-promotion and link sharing.</li>
        <li>Always disclose that you are a builder or team member when posting or replying.</li>
        <li>Never paste duplicate copy across multiple platforms; adapt posts for each audience.</li>
        <li>Answer every comment, question, and piece of user feedback thoughtfully.</li>
      </UL>
    </article>
  );
}
