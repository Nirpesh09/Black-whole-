import { safeJsonLd } from "@/lib/html-sanitize";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Eye, FileText, Globe2, MessageSquareText, Rocket, WandSparkles } from "lucide-react";
import { PageShell, Section } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import pipelineImage from "@/assets/docs-prompt-pipeline.jpg";
import workflowImage from "@/assets/docs-live-workflow.jpg";
import publishImage from "@/assets/docs-publish-flow.jpg";

const GUIDE_URL = "https://blackwhole.online/guides/how-to-build-a-website-with-ai";

export const Route = createFileRoute("/guides/how-to-build-a-website-with-ai")({
  head: () => ({
    meta: [
      { title: "How to Build a Website with AI: Step-by-Step Guide — Black Whole" },
      { name: "description", content: "Learn how to build a website with AI, from writing a useful prompt to reviewing, refining, and publishing a complete site with an AI website creator." },
      { property: "og:title", content: "How to Build a Website with AI: Step-by-Step Guide" },
      { property: "og:description", content: "Follow a real prompt from first draft to a reviewed and published AI-built website." },
      { property: "og:type", content: "article" },
      { property: "og:url", content: GUIDE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "How to Build a Website with AI: Step-by-Step Guide" },
      { name: "twitter:description", content: "A practical prompt-to-publish tutorial for creating a complete website with AI." },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: GUIDE_URL }],
  }),
  component: AiWebsiteGuide,
});

const STEPS = [
  { icon: FileText, label: "Brief", detail: "Define the visitor, offer, pages, and action." },
  { icon: MessageSquareText, label: "Prompt", detail: "Describe the outcome in plain language." },
  { icon: WandSparkles, label: "Build", detail: "Let the agent create and check the site." },
  { icon: Eye, label: "Review", detail: "Inspect the real preview on desktop and mobile." },
  { icon: Rocket, label: "Publish", detail: "Verify the details, then put the site online." },
] as const;

const FAQ = [
  ["Can AI build an entire website?", "Yes. An AI website creator can generate the layout, copy, pages, navigation, styling, and working interactions from a written brief. You still need to review factual details and test the final result before publishing."],
  ["Do I need to know how to code?", "No. You can describe changes in normal language and work from the live preview. Black Whole also keeps the generated files available for people who want to inspect or export the code."],
  ["What should I include in an AI website prompt?", "Include what the business does, the target visitor, the main action, required pages or sections, real content, and a clear visual direction. Specific constraints produce a more useful first draft than broad adjectives alone."],
  ["Can I edit the website after AI creates it?", "Yes. Send focused follow-up instructions, such as replacing a section, changing the visual hierarchy, or improving the mobile menu. Each request updates the existing project rather than forcing you to start again."],
  ["How do I publish an AI-built website?", "Review the copy, links, forms, mobile layout, page title, and description. Then use Publish to create a public address. You can continue editing and republish later without changing that address."],
] as const;

function Figure({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  return <figure className="overflow-hidden rounded-lg border border-border bg-card"><img src={src} alt={alt} width={1600} height={912} className="aspect-video w-full object-cover" /><figcaption className="border-t border-border px-4 py-3 text-sm text-muted-foreground">{caption}</figcaption></figure>;
}

function PromptBlock({ children }: { children: string }) {
  return <blockquote className="border-l-2 border-primary bg-muted px-5 py-4 text-[15px] leading-7 text-foreground">“{children}”</blockquote>;
}

function AiWebsiteGuide() {
  const structuredData = {
    "@context": "https://schema.org", "@type": "HowTo", name: "How to build a website with AI",
    description: "A practical guide to turning a written brief into a reviewed and published website with AI.",
    datePublished: "2026-09-23", dateModified: "2026-09-23", totalTime: "PT30M",
    step: STEPS.map((step, index) => ({ "@type": "HowToStep", position: index + 1, name: step.label, text: step.detail, url: `${GUIDE_URL}#step-${index + 1}` })),
  };

  return (
    <PageShell eyebrow="Practical guide" title="How to build a website with AI: from prompt to published site" intro="This tutorial follows one example from a rough idea to a live website. You will see what to put in the first prompt, what the AI website creator does, what to review, and how to publish without writing code." updated="September 23, 2026">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }} />
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-5">
        {STEPS.map((step, index) => { const Icon = step.icon; return <a key={step.label} href={`#step-${index + 1}`} className="bg-card p-4 text-foreground no-underline transition-colors hover:bg-muted"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span><strong className="mt-3 block text-sm">{index + 1}. {step.label}</strong><span className="mt-1 block text-xs leading-5 text-muted-foreground">{step.detail}</span></a>; })}
      </div>
      <Figure src={pipelineImage} alt="A website request moving through planning, page creation, checking, and live preview" caption="The complete path: describe the site, let the agent build it, inspect the result, and publish only when it is ready." />

      <Section id="what-ai-builds" title="What an AI website creator actually does">
        <p>An AI website creator turns instructions into a working project. Instead of choosing a template and filling every box yourself, you describe the business, audience, content, and visual direction. The agent decides how to structure the pages, writes the first version, and shows the result in a browser preview.</p>
        <p>The important shift is that your job becomes directing and reviewing. AI is fast at producing structure, but you remain responsible for truthful prices, contact details, policies, product claims, and the final decision to publish.</p>
      </Section>

      <Section id="step-1" title="Step 1: Prepare a useful website brief">
        <p>Before opening the builder, write down five facts. They prevent the first draft from becoming a generic template:</p>
        <ul className="ml-5 list-disc space-y-2"><li><strong>Purpose:</strong> what the website must achieve.</li><li><strong>Audience:</strong> who should immediately feel that the site is for them.</li><li><strong>Offer:</strong> the product, service, project, or work being presented.</li><li><strong>Action:</strong> book, buy, contact, join, download, or read.</li><li><strong>Proof:</strong> real testimonials, results, credentials, photos, or process details.</li></ul>
        <p>For this walkthrough, imagine a two-person ceramics studio in Pune. It needs a home page, class information, a small gallery, and an email booking action. That is enough context to begin.</p>
      </Section>

      <Section id="step-2" title="Step 2: Write the first prompt">
        <p>A strong prompt combines the brief with concrete design constraints. Start with this:</p>
        <PromptBlock>Build a website for Kalpana Studio, a two-person ceramics workshop in Pune. The main goal is to fill weekend classes. Create a home page with an introduction, upcoming classes, a gallery, the making process, and an email booking call to action. Use warm natural colors, large close-up pottery photography, and calm editorial typography. Avoid a corporate or glossy look. Make the mobile version easy to scan.</PromptBlock>
        <p>Notice what the prompt does not say: “make it amazing” or “make it modern.” Those phrases do not explain what the visitor needs. The example names the business, location, conversion goal, content, visual evidence, and a style to avoid.</p>
        <p>If you have real copy, brand colors, or a reference website, include them. A reference can explain visual rhythm, but ask for the underlying qualities rather than an exact copy.</p>
      </Section>

      <Section id="step-3" title="Step 3: Let the agent build — and read its work">
        <p>Submit the prompt in Build mode. Black Whole evaluates whether essential information is missing, then creates the site and reports real activity as it works. If a choice would materially change the result, such as whether classes require payment or only an enquiry, answer the clarification before the build continues.</p>
        <Figure src={workflowImage} alt="AI website workspace showing the conversation, generated files, activity, and live website preview" caption="The conversation, generated files, activity, and live page remain connected, so every revision has visible evidence." />
        <p>You do not need to manage the internal plan. The agent records the work it needs to do and proceeds. Watch for completed files, checks, and the preview rather than a decorative loading animation.</p>
      </Section>

      <Section id="step-4" title="Step 4: Review the first draft like a visitor">
        <p>Do not begin by changing colors. First, test whether the page communicates the right thing:</p>
        <ol className="ml-5 list-decimal space-y-2"><li>Can a visitor identify the business and location from the first screen?</li><li>Is the next class or primary offer easy to find?</li><li>Does the main button describe the action clearly?</li><li>Are every price, date, email address, and claim accurate?</li><li>Does the mobile version keep the same hierarchy without horizontal scrolling?</li><li>Do navigation links, forms, and buttons work?</li></ol>
        <p>Then send one focused revision at a time. For example:</p>
        <PromptBlock>Replace the generic introduction with a shorter statement about small-batch tableware. Move the next workshop above the gallery, show its date and price, and change the main button to “Reserve a workshop place.” Keep the current typography and colors.</PromptBlock>
        <p>This is how to use AI to build a website without losing control: point to the visible problem, describe the desired outcome, and protect the parts that already work.</p>
      </Section>

      <Section id="step-5" title="Step 5: Check search and trust details, then publish">
        <p>Before publishing, complete a final pass:</p>
        <ul className="ml-5 list-disc space-y-2"><li>Give every public page a specific title and description.</li><li>Use one clear H1 that matches what the page offers.</li><li>Add meaningful alternative text to informative images.</li><li>Remove invented testimonials, addresses, phone numbers, and results.</li><li>Check the privacy policy if a form collects personal information.</li><li>Preview the site at phone and desktop sizes.</li></ul>
        <Figure src={publishImage} alt="An AI-built website moving from generated project files through checks to a published web address" caption="Publishing is the last checkpoint, not the first: verify the content and interactions before making the site public." />
        <p>Select <strong>Publish</strong> in the workspace when the checks pass. Black Whole creates a public address for the site. Future edits stay private until you publish again, so visitors continue seeing the last completed version while you work.</p>
      </Section>

      <Section id="example" title="The finished example: what changed from the first prompt">
        <div className="grid gap-3 sm:grid-cols-2">{["A specific opening message replaced generic studio copy.", "The next workshop moved into the first visitor journey.", "A concrete booking action replaced a vague Learn more button.", "Real dates and prices became easy to check before contacting.", "The gallery supported the craft story instead of delaying the offer.", "Mobile navigation and every action were checked before launch."].map((item) => <div key={item} className="flex gap-3 border-t border-border py-3 text-sm leading-6 text-muted-foreground"><Check className="mt-1 h-4 w-4 shrink-0 text-primary" /><span>{item}</span></div>)}</div>
        <p>Browse the <Link to="/showcase" className="font-semibold text-primary underline">Black Whole showcase</Link> to see how different prompts become portfolios, product pages, dashboards, and business sites.</p>
      </Section>

      <Section id="mistakes" title="Common AI website mistakes to avoid">
        <ul className="ml-5 list-disc space-y-2"><li><strong>Prompting with adjectives only.</strong> “Premium and modern” is weaker than naming the audience, evidence, and desired action.</li><li><strong>Requesting everything at once.</strong> Build the main visitor journey first, then add secondary features.</li><li><strong>Accepting invented facts.</strong> AI can draft copy, but only you can confirm business details and claims.</li><li><strong>Ignoring mobile.</strong> A desktop preview cannot prove that menus, forms, and long headings work on a phone.</li><li><strong>Rebuilding instead of revising.</strong> Focused follow-up prompts preserve good work and make each change easier to judge.</li></ul>
      </Section>

      <Section id="faq" title="Frequently asked questions">
        <div className="divide-y divide-border border-y border-border">{FAQ.map(([question, answer]) => <details key={question} className="group py-4"><summary className="cursor-pointer list-none pr-8 font-semibold text-foreground marker:content-none">{question}</summary><p className="mt-3 text-[15px] leading-7 text-muted-foreground">{answer}</p></details>)}</div>
      </Section>

      <section className="border-y border-border py-8 text-center"><Globe2 className="mx-auto h-6 w-6 text-primary" /><h2 className="mt-3 text-2xl font-bold">Turn your brief into a working website</h2><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Start with the example prompt, replace its details with yours, and refine the result from the live preview.</p><Button asChild className="mt-5"><Link to="/auth" search={{ redirect: undefined, verify: undefined, email: undefined }}>Build your website <ArrowRight /></Link></Button></section>
    </PageShell>
  );
}