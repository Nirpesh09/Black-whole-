// Blog post content for Black Whole — original editorial articles.
// Article lengths depend on the work being documented.

export interface BlogSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface BlogFaq {
  question: string;
  answer: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  date: string; // display date
  datePublished: string; // ISO
  dateModified?: string; // ISO
  readingMinutes: number;
  tags: string[];
  intro: string[];
  sections: BlogSection[];
  faq: BlogFaq[];
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "how-to-write-a-website-brief-ai-understands",
    title: "How to write a website brief an AI actually understands",
    description:
      "The quality of an AI-built website is decided before the build starts. Learn how to write a brief with the audience, offer, proof, and constraints that turn a vague prompt into a site that works.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    dateModified: "2026-12-19",
    readingMinutes: 9,
    tags: ["Prompting", "Strategy"],
    intro: [
      "Most disappointing AI website builds fail in the first thirty seconds — not in the generation, but in the brief. The prompt says something like “make me a modern website for my bakery,” and the AI, having almost nothing concrete to work with, fills the gaps with stock phrases, invented opening hours, and a layout that could belong to anyone. The result looks finished and says nothing.",
      "A website brief is the set of decisions you make before the AI starts. It does not need to be long or formal. It needs to answer the questions the AI cannot answer for you: who the site is for, what it must get the visitor to do, what is true about the business, and what it should look and feel like. This article shows you how to write one, with a worked example you can copy.",
    ],
    sections: [
      {
        heading: "Why the brief matters more than the tool",
        paragraphs: [
          "AI website builders differ in models, templates, and polish, but they all share one property: they are excellent at executing a clear direction and mediocre at inventing one. When the direction is vague, the model reaches for the statistical average of every website it has seen — hero headline, three feature cards, testimonial carousel, footer. That average is the enemy of a site that converts.",
          "A good brief changes the model's job from invention to execution. Instead of asking it to guess your audience, offer, and taste, you hand it those decisions and let it spend its effort on structure, hierarchy, and craft. In practice, thirty minutes spent on a brief saves hours of “no, not like that” revisions.",
          "There is a second reason the brief matters: it becomes your review checklist. When the first draft arrives, you compare it against the brief line by line. Anything the AI invented that was not in the brief — prices, testimonials, statistics — gets flagged immediately instead of slipping into the published site.",
        ],
      },
      {
        heading: "The six decisions every brief needs",
        paragraphs: [
          "You do not need a twenty-page document. Six short decisions, written as plain sentences, cover almost everything an AI builder needs:",
        ],
        bullets: [
          "Audience: exactly who should feel the site was made for them. “Small bakery owners” is better than “customers”; “parents choosing a weekend baking class for kids aged 8–12” is better still.",
          "Single most important action: the one thing a visitor should do. Book, buy, call, subscribe, apply. If everything is important, nothing is — pick one and let the rest be secondary.",
          "Offer, stated concretely: what you sell or provide, in nouns and numbers. “Sourdough baking classes, 12 seats, every Saturday, ₹1,800 per person” beats “artisan baking experiences.”",
          "Proof: the real evidence a skeptical visitor would accept. Years in business, number of customers, press mentions, certifications, photos of actual work. If you have none yet, say what you will add later rather than letting the AI invent it.",
          "Pages and sections: the pages you know you need (home, classes, gallery, contact) and any section that must exist (pricing table, FAQ, booking form).",
          "Visual direction: two or three concrete references — a color mood, a typeface feel, sites you like and specifically what you like about them, plus anything to avoid (“no stock photos of wheat fields”).",
        ],
      },
      {
        heading: "A worked example: from vague to buildable",
        paragraphs: [
          "Here is the vague version: “Build a website for my bakery. Make it modern and warm.” An AI will produce something, but “modern and warm” could describe ten thousand sites, and nothing tells it what the bakery sells, to whom, or what the visitor should do.",
          "Here is the same business, briefed properly:",
          "“Build a website for Crumb & Craft, a sourdough micro-bakery in Indiranagar, Bengaluru. Audience: health-conscious professionals aged 25–40 who buy bread weekly. Primary action: pre-order the Saturday bake via a simple form (name, phone, loaf count). Pages: home, our bread, pre-order, about. Proof: 400+ weekly regulars, featured in a local food blog (link provided), 48-hour fermented dough, no preservatives. Visual direction: warm cream and deep brown, editorial serif headlines, close-up photography of scored loaves, calm and uncluttered — avoid glossy corporate food styling and avoid any stock imagery.”",
          "Notice what changed: the AI now knows the business name, location, audience, the exact conversion, the pages, real proof points, and a visual direction with both a target and a guardrail. The first draft from this brief will still need review, but it will be recognizably this bakery's site rather than a generic template.",
        ],
      },
      {
        heading: "A price change that tests the brief",
        paragraphs: [
          "Consider a café with three drinks. A request to “show the cheapest price on the home page” could produce a beautifully styled ₹90 heading copied from today’s menu. It would look right in a screenshot. The next price change would reveal whether the builder understood the job.",
          "Try this acceptance test in the café example. Give the drinks prices of ₹90, ₹140 and ₹165. Raise the first to ₹150. The home page must now quote ₹140 while the menu still lists filter coffee first. Change the third price to ₹95. This catches a builder that compares prices alphabetically, because the text “140” sorts before “95”.",
          "That experiment changes the brief. Ask for one editable price list, a numeric minimum calculated at export, and a warning when a price is missing. Include a final test that follows the menu link after download. Someone opening a folder on a laptop should see the same two prices you checked in the editor.",
        ],
      },
      {
        heading: "What to leave out of the brief",
        paragraphs: [
          "Two things do not belong in a brief. First, implementation instructions: do not tell the AI which framework, layout grid, or animation library to use unless you have a real reason. You are buying judgment, not just typing speed — let the builder choose the mechanics while you own the message.",
          "Second, content you do not have. If the testimonials, team photos, or case studies do not exist yet, write “testimonials section with placeholder structure — I will supply real quotes before publishing” rather than leaving the AI to invent five-star reviews from fictional customers. Invented social proof is the fastest way to destroy trust, and it is also the thing AI is most tempted to fabricate.",
        ],
      },
      {
        heading: "Turning the brief into the first prompt",
        paragraphs: [
          "Your brief becomes your first prompt almost verbatim. Paste the six decisions as structured sentences, then add one line about what the first screen must communicate: the business, the offer, and the action, visible without scrolling. That first screen is where most AI builds fail, because the model spreads content evenly instead of front-loading the message.",
          "After the first draft, resist the urge to rewrite the whole brief. Review against the six decisions, list the two or three biggest gaps, and send them as focused follow-ups: “Move the pre-order form above the gallery and show Saturday's remaining loaf count near the button. Keep the colors and typography.” Small, specific revisions compound; wholesale rewrites reset progress.",
          "Keep the brief itself. When you add a page in three months, the brief reminds you — and the AI — what the site promised, so the new page matches instead of drifting into a different voice.",
        ],
      },
    ],
    faq: [
      {
        question: "How long should an AI website brief be?",
        answer:
          "One page is plenty — roughly 200 to 400 words covering audience, action, offer, proof, pages, and visual direction. Longer briefs tend to repeat themselves; shorter ones leave the AI guessing.",
      },
      {
        question: "Should I write the website copy myself first?",
        answer:
          "Write the facts (prices, hours, names, the offer) yourself, because only you know them. Let the AI draft the marketing sentences around those facts, then edit the draft for accuracy and tone.",
      },
      {
        question: "What if I don't know my audience precisely?",
        answer:
          "Describe your best guess and one observable behavior: “people who currently DM us on Instagram to ask about weekend availability.” A rough-but-real audience beats a polished-but-fictional persona.",
      },
    ],
  },
  {
    slug: "ai-website-builders-compared-what-to-look-for",
    title: "AI website builders compared: what to actually look for",
    description:
      "Every AI website builder claims to turn prompts into sites. This guide breaks down the criteria that actually matter — output ownership, revision workflow, publishing, pricing traps, and how to test-drive one before committing.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 10,
    tags: ["Comparison", "Strategy"],
    intro: [
      "The AI website builder market went from a handful of experiments to a crowded shelf in about two years. Every product shows the same demo: type a sentence, watch a website appear. The demos are all impressive and all hide the same things — what happens on the tenth revision, who owns the result, and what it costs when the site is real.",
      "This guide is not a ranked list that will be outdated next quarter. It is the set of criteria that actually determines whether you will be happy with a builder six months from now, and how to test each one in a single afternoon.",
    ],
    sections: [
      {
        heading: "Criterion 1: What the output actually is",
        paragraphs: [
          "The most important question is also the least asked in marketing pages: when the build finishes, what do you have? There are roughly three answers in the market. Some builders produce a real codebase — HTML, CSS, and JavaScript files you can download, inspect, and host anywhere. Some produce a project locked inside their platform: you can edit it there, publish through them, but never take the files elsewhere. A third group generates a design mockup that still needs a developer to make it real.",
          "For a business site you intend to keep for years, the first category is meaningfully better. Platforms change pricing, get acquired, or shut down; files are forever. Ask directly: “Can I export the complete source?” and “Can I host it on my own domain without your platform?” If the answer is vague, assume lock-in.",
          "Also ask what the code quality is like. You do not need to read code to test this: publish the test site and run it through Google's PageSpeed Insights. Builders that generate bloated, script-heavy output will show it in the performance score — and performance is a ranking factor.",
        ],
      },
      {
        heading: "Criterion 2: The revision workflow",
        paragraphs: [
          "The demo shows the first draft. Your real experience will be the twentieth revision. The difference between builders is how precisely you can change things: can you point at a section and say “make this narrower,” or do you regenerate whole pages and hope? Can you undo a bad change? Does the builder remember earlier decisions, or does each message start from a blank understanding?",
          "Test this deliberately during a trial: build something small, then make five specific changes — reword a headline, swap an image, add a page, change the color of one button, fix the mobile menu. Note which changes worked first try and which required three attempts or broke something else. That ratio is your future.",
          "Pay special attention to how the builder handles your corrections. The good ones treat your message as a revision to the existing site; the weak ones silently rebuild from scratch, losing details you had already approved. Ask: “Do revisions preserve the parts I already approved?”",
        ],
      },
      {
        heading: "Criterion 3: Publishing and your domain",
        paragraphs: [
          "A website builder that cannot publish is a design toy. Check: does it offer one-click publishing, custom domains, and HTTPS? Is the published URL permanent, or does it change on every publish? Can you unpublish? What happens to the site if you cancel the subscription — does it stay up, go down, or become a “please upgrade” page?",
          "The cancellation question is the one companies least want to answer and the one you most need answered. A builder confident in its value will let a cancelled site keep running (possibly with a badge) or at least let you export everything. One that holds your live site hostage to the subscription deserves skepticism.",
        ],
      },
      {
        heading: "Criterion 4: Pricing traps",
        paragraphs: [
          "AI builder pricing usually combines a subscription with usage credits for generations. The traps are in the details: credits that expire monthly whether you build or not, “AI actions” that count every tiny revision, published sites that cost extra, and custom domains gated behind the highest tier.",
          "Model the cost for your actual usage, not the marketing example. If you will revise heavily in month one and then barely touch the site, a builder with cheap publishing and expensive generation credits may still be cheaper than a flat subscription — or the reverse. Also check whether you can bring your own AI API key: builders that allow it are usually dramatically cheaper at volume, because you pay the model provider's raw rates.",
        ],
      },
      {
        heading: "Criterion 5: The boring fundamentals",
        paragraphs: [
          "Finally, the unglamorous checklist that separates serious tools from demos: page-level SEO controls (titles, descriptions, semantic headings), mobile responsiveness you can verify in the preview, form handling that actually delivers, analytics integration, backup and version history, and a way to contact a human when something breaks.",
          "Two items on that list deserve emphasis because buyers consistently underweight them. First, version history: you will eventually ask for a change that makes things worse, and the difference between a five-second undo and a two-hour rebuild is the difference between a tool you trust and one you fear. Second, human support: AI builders fail in novel ways — a publish that hangs, a preview that renders blank on one phone model — and when that happens you need a person who can look at your project, not a chatbot that rephrases the docs.",
          "Run through this list with a trial project before you commit a real business site to any builder. An afternoon of testing is cheap; migrating a live business site off the wrong platform is not.",
        ],
      },
    ],
    faq: [
      {
        question: "Are free AI website builders worth using?",
        answer:
          "For learning and experiments, yes. For a business, read the limits carefully: free tiers usually cap generations, watermark the output, or withhold custom domains and export. The free tier tells you whether you like the workflow; assume you will pay for anything public-facing.",
      },
      {
        question: "Will Google penalize AI-generated websites?",
        answer:
          "Google penalizes low-quality content regardless of how it was produced. An AI-built site with original, accurate, useful content ranks normally; an AI-built site full of generic filler does not. The tool is not the ranking factor — the content is.",
      },
      {
        question: "Can I switch builders later?",
        answer:
          "Only if you can export the code. With export, switching means re-uploading files to new hosting. Without it, switching means rebuilding from scratch. This is why output ownership is criterion number one.",
      },
    ],
  },
  {
    slug: "prompt-to-published-complete-workflow",
    title: "From prompt to published: a complete AI website workflow",
    description:
      "A start-to-finish workflow for taking an AI-generated website live: briefing, first draft, revision passes, pre-publish checks, launch, and what to do in the first 30 days after publishing.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 11,
    tags: ["Workflow", "Tutorial"],
    intro: [
      "Watching an AI build a website in minutes creates a misleading impression: that publishing is also minutes away. In reality, the generation is the fastest part of the process. What separates a site that launches well from one that embarrasses its owner is everything around the generation — the brief, the revision discipline, the pre-publish checks, and the first month of fixes.",
      "This article lays out the complete workflow we recommend: six phases from blank page to live site, with the checks at each gate that prevent the most common failures.",
    ],
    sections: [
      {
        heading: "Phase 1: Brief (30–60 minutes)",
        paragraphs: [
          "Write the brief before you open the builder. Audience, single most important action, concrete offer, real proof, required pages, and visual direction with one thing to avoid. This document becomes both your first prompt and your review checklist later — the hour you spend here is the highest-leverage hour of the whole project.",
          "Gather your raw materials in the same sitting: logo files, brand colors, real photographs, prices, addresses, bios, testimonials you have permission to use. AI cannot photograph your shop or know your prices. Every real asset you supply is one fewer thing the model will invent.",
        ],
      },
      {
        heading: "Phase 2: First draft (15–30 minutes of your time)",
        paragraphs: [
          "Paste the brief as your first prompt and add one line about the first screen: what a visitor must understand without scrolling. Then let the builder work. Resist the urge to micro-direct mid-build — most builders do better work when given the whole brief at once than when steered sentence by sentence.",
          "When the draft arrives, do not start by restyling. Read it as a stranger would: does the first screen say what the business is, what it offers, and what to do next? Scroll once through the whole page checking only for invented facts — prices, statistics, testimonials, team members you do not recognize. Mark every invention; you will replace or remove all of them before launch.",
        ],
      },
      {
        heading: "Phase 3: Revision passes (1–3 rounds)",
        paragraphs: [
          "Revise in passes, one concern per pass. Pass one is message and structure: headlines, section order, calls to action. Pass two is proof and detail: real testimonials, correct prices, working links. Pass three is visual polish: spacing, image choices, mobile behavior.",
          "Make each revision a single focused instruction that names the visible problem and the desired outcome: “The pricing section is below the footer call-to-action on mobile; move it above the testimonials and show the monthly price first.” Batching five unrelated changes into one message makes it impossible to tell which change caused a new problem.",
          "Know when to stop. A website is never finished, only published. If the brief's checklist is satisfied and the pre-publish checks pass, ship it — you will learn more from a week of real visitors than from a fourth revision round.",
        ],
      },
      {
        heading: "Phase 4: Pre-publish checks (the gate that matters)",
        paragraphs: [
          "Run this checklist literally, item by item, before you publish:",
        ],
        bullets: [
          "Every price, date, phone number, email address, and address is real and current.",
          "No invented testimonials, statistics, client logos, or press mentions remain.",
          "Every button and link does something — no dead buttons, no placeholder links.",
          "Forms submit successfully and the message actually arrives where it should.",
          "The site works on a real phone: no horizontal scrolling, readable text, tappable buttons, working menu.",
          "Each page has a specific title and meta description; images that matter have alt text.",
          "The privacy policy exists and is linked in the footer, especially if any form collects personal data.",
          "Loading is acceptably fast on a mid-range phone over mobile data.",
        ],
      },
      {
        heading: "Phase 5: Publish and verify",
        paragraphs: [
          "Publish, then immediately verify as a visitor: open the public URL in a private browser window on both desktop and phone. Click every primary action. Submit the contact form with a test message. This five-minute check catches the class of problems that only appear on the public URL — mixed content warnings, forms pointed at test endpoints, assets that loaded from the builder but not from the CDN.",
          "If you connected a custom domain, check that both the www and non-www versions resolve, that HTTPS works, and that old links redirect rather than 404. Set up basic analytics on day one so the first month's data is complete.",
        ],
      },
      {
        heading: "Phase 6: The first 30 days",
        paragraphs: [
          "A new site is a hypothesis. In the first month, watch three things: where visitors come from, which pages they actually read, and where they drop off before acting. Analytics will tell you within weeks whether the headline earns its place or the call to action is invisible.",
          "Fix in small weekly batches rather than redesigning. Change the headline, wait a week, measure. Move the form, wait, measure. This is also when you discover the content gaps real visitors expose — the question three people email you about is the FAQ entry you should have written.",
          "After thirty days, do one honest review against the original brief: did the site do the one job you gave it? If yes, the workflow worked. If no, the brief was probably wrong, not the builder — and that is useful information for the next iteration.",
        ],
      },
    ],
    faq: [
      {
        question: "How long does the whole workflow take for a typical small business site?",
        answer:
          "One to three working days of elapsed time, with roughly four to six hours of your active attention. The briefing and the pre-publish checks are the parts you cannot compress; the generation itself is the shortest phase.",
      },
      {
        question: "Should I publish an imperfect site or keep revising?",
        answer:
          "Publish when the brief's checklist and the pre-publish checks pass, even if the design is not your dream. Real visitor data improves a site faster than private revision. The exception: never publish with invented facts or broken core actions.",
      },
      {
        question: "How often should I update the site after launch?",
        answer:
          "Content that changes (prices, hours, team, portfolio) should be updated the week it changes. Structural changes can wait for the monthly review. A site that is accurate but plain beats a beautiful site with last year's prices.",
      },
    ],
  },
  {
    slug: "seo-basics-for-ai-generated-websites",
    title: "SEO basics for AI-generated websites",
    description:
      "AI builds the pages; you own the rankings. The essential SEO checklist for AI-generated sites: titles, headings, content depth, speed, mobile, structured data, and the mistakes that keep AI-built sites invisible.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 10,
    tags: ["SEO", "Marketing"],
    intro: [
      "There is a persistent myth that AI-generated websites cannot rank on Google. The truth is simpler and less comforting: Google does not care how your HTML was produced. It cares whether the page satisfies the person who searched. AI-built sites fail at SEO for the same reasons any sites fail — thin content, weak titles, slow pages, no structure — and those are all fixable.",
      "This is the essential checklist. Nothing here requires an SEO agency; everything here is within reach of the person who built the site.",
    ],
    sections: [
      {
        heading: "First: understand what Google actually evaluates",
        paragraphs: [
          "Google's systems reward pages that demonstrate experience, expertise, authoritativeness, and trustworthiness on the topic — and, more concretely, pages where the searcher stops searching. If someone searches “sourdough baking class Pune,” clicks your page, and does not go back to Google, that is a strong signal your page answered the query.",
          "AI-generated content is not penalized as a category. What is penalized — or rather, what simply does not rank — is content that says nothing distinctive: generic paragraphs that could appear on any competitor's site, no original information, no evidence the author knows the subject. An AI can draft the scaffolding, but the ranking comes from what only you can add: real details, real experience, real answers.",
        ],
      },
      {
        heading: "Titles, descriptions, and headings",
        paragraphs: [
          "Every public page needs three things, and AI builders sometimes generate weak versions of all three:",
        ],
        bullets: [
          "Title tag: under 60 characters, front-load the topic and the differentiator. “Sourdough Baking Classes in Pune — Crumb & Craft” beats “Welcome to our website.”",
          "Meta description: 140–160 characters that read like ad copy for the click. It does not directly affect rankings, but it affects click-through rate, which does matter.",
          "One H1 per page that matches the search intent, then H2s that structure the answer. Do not let five sections all be H1s, and do not skip heading levels.",
        ],
      },
      {
        heading: "Content depth: the real ranking factor",
        paragraphs: [
          "The pages that rank answer the query completely. For a service page, that means: what it is, who it is for, what it costs, how it works, what happens next, and answers to the obvious objections — with specifics, not adjectives. A 300-word page of generic marketing copy will not outrank a competitor's 1,500-word page of detailed answers, regardless of which tool built either.",
          "This is where AI-built sites most often fail: the first draft ships with plausible-sounding but shallow copy. Your job is to deepen it. Add the pricing table with real numbers. Add the FAQ with the ten questions customers actually ask. Add the process section with real steps and timelines. Depth is not length for its own sake — it is the complete answer.",
          "A practical test for depth: read the page and ask whether a competitor could publish the identical text without changing a word. If yes, the page has no distinctive value and will not rank. Rewrite until the page contains information, opinions, or evidence that only you could provide — your prices, your process, your results, your answers to the awkward questions.",
          "One caution: do not publish AI-hallucinated facts to gain depth. Invented statistics and fake testimonials will eventually be discovered, and the reputational damage dwarfs any ranking benefit. Depth must be true depth.",
        ],
      },
      {
        heading: "Speed, mobile, and technical hygiene",
        paragraphs: [
          "Google uses page experience signals — loading speed, interactivity, visual stability — as ranking factors, and they are tie-breakers that frequently decide close contests. Test every important page with PageSpeed Insights and fix what it flags: oversized images (compress and use modern formats), render-blocking scripts, and layout shift from late-loading content.",
          "Mobile is not a separate checklist anymore; Google predominantly uses the mobile version for indexing. Preview every page on a real phone, not just a narrowed desktop window. Check that text is readable without zooming, buttons are tappable, and nothing requires horizontal scrolling.",
          "Technical hygiene: one canonical URL per page, no broken internal links, an XML sitemap submitted in Search Console, and HTTPS everywhere. AI builders usually handle the infrastructure; verify it anyway.",
        ],
      },
      {
        heading: "Structured data and local signals",
        paragraphs: [
          "Structured data (schema.org markup) helps Google understand your content and can earn rich results — star ratings, event details, FAQ dropdowns directly in search results. For a local business, LocalBusiness markup with the real address, hours, and phone number is high-value and takes minutes to add.",
          "If you serve a geographic area, the local signals matter more than most on-page tweaks: a complete Google Business Profile, consistent name-address-phone across the web, and genuine customer reviews. An AI-built website plus a neglected business profile will lose to a mediocre website with a strong profile.",
        ],
      },
      {
        heading: "The mistakes that keep AI-built sites invisible",
        paragraphs: [
          "The pattern we see repeatedly: the owner publishes the first draft, waits three months, gets no traffic, and concludes “AI websites don't rank.” The actual causes are almost always the same — the site shipped with thin generic copy, no one ever wrote the FAQ or the pricing details, titles are all “Home” and “Services,” images are 4MB uploads, and nobody submitted a sitemap. None of those are AI problems; they are finishing problems.",
          "Treat launch as the start of SEO, not the end. Publish, then spend one focused day on the checklist above, then add one genuinely useful page or article per month. Compounding beats perfection.",
        ],
      },
    ],
    faq: [
      {
        question: "Does Google penalize AI-written content?",
        answer:
          "No. Google's guidance targets low-quality content regardless of origin. Original, accurate, helpful content ranks whether a human typed it or an AI drafted it. Mass-produced generic filler does not rank, whoever — or whatever — produced it.",
      },
      {
        question: "How long until a new AI-built site ranks?",
        answer:
          "Expect 3–6 months for competitive queries, sometimes faster for specific local or niche queries with little competition. The sandbox period is normal; consistent publishing of useful content shortens it.",
      },
      {
        question: "Do I need a blog for SEO?",
        answer:
          "Not necessarily, but regularly answering your customers' real questions in depth is the most reliable way to earn rankings for a small site. A dozen genuinely useful articles beats a hundred thin ones.",
      },
    ],
  },
  {
    slug: "how-much-does-ai-website-generation-cost",
    title: "How much does AI website generation really cost?",
    description:
      "Subscriptions, credits, API keys, domains, and the hidden costs nobody mentions. A complete breakdown of what AI website builders actually cost in year one — and how to pay less.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 9,
    tags: ["Pricing", "Strategy"],
    intro: [
      "“Build a website free with AI” is technically true and practically misleading. The generation might be free; the website is not. Between subscriptions, generation credits, domains, and the costs that only appear after launch, the first-year price of an AI-built website ranges from roughly zero to several thousand dollars depending on choices most buyers do not know they are making.",
      "This article breaks down every cost category honestly, so you can budget the real number instead of discovering it.",
    ],
    sections: [
      {
        heading: "The three pricing models",
        paragraphs: [
          "AI website builders price in three broad ways. Flat subscriptions (typically $10–$50/month) include a bundle of AI generations and hosting. Credit systems sell generations separately — you might pay $20/month for the platform plus $0.10–$0.50 per AI action, with heavy builds consuming dozens of actions. And bring-your-own-key (BYOK) builders charge little or nothing for the platform while you pay the AI provider directly per token, which at current rates often works out to cents per page.",
          "None of these is universally cheapest. A flat subscription wins if you revise constantly. Credits win if you build once and barely touch the site afterward. BYOK wins at volume and for tinkerers, but requires you to manage an API key and watch usage. Before choosing, estimate honestly: will you generate 10 pages or 200? Revise daily or yearly?",
        ],
      },
      {
        heading: "The visible costs, itemized",
        paragraphs: [
          "For a typical small business site in year one, expect:",
        ],
        bullets: [
          "Builder subscription or credits: $0–$600. Free tiers cover experiments; a serious small site usually lands on a paid tier for custom domains and export.",
          "AI generation itself: $5–$200 if metered. A 5-page site with two revision rounds is a modest number of generations; a 40-page content site with heavy iteration is not.",
          "Custom domain: $10–$20/year for the registration itself. Some builders bundle it; most charge the subscription tier that unlocks it.",
          "Hosting and SSL: usually included in the builder subscription. If you export and self-host, static hosting can be free or a few dollars a month.",
          "Email: business email (Google Workspace, etc.) is $6–$12/user/month — frequently forgotten in website budgets and often larger than the site cost itself.",
        ],
      },
      {
        heading: "The hidden costs nobody mentions",
        paragraphs: [
          "The invoice is not the budget. Four costs hide outside it:",
          "First, your time. A “ten-minute website” still needs your brief, your review, your real content, and your pre-publish checks — budget half a day minimum, and value it honestly. Second, content you do not have: photography, logo cleanup, copywriting help. AI can draft copy but cannot photograph your premises; a half-day shoot or a stock subscription is a real line item.",
          "Third, the revision treadmill. Builders with per-action credit pricing make the tenth revision feel free and the hundredth expensive. Set a revision budget per project — in money or in rounds — and stick to it. Fourth, migration risk: if the builder holds your site hostage to the subscription (no export), your switching cost later is a full rebuild. Price that risk into the decision today.",
        ],
      },
      {
        heading: "How to pay less without getting less",
        paragraphs: [
          "Four levers actually move the number. One: write a good brief before you generate — every avoided revision round is money saved under credit pricing. Two: use BYOK if the builder supports it; raw API rates are a fraction of bundled credit prices at volume. Three: batch your revisions into focused rounds instead of dripping single-sentence changes across weeks. Four: export your finished site and self-host the static files if you barely change it — you may not need the subscription after month two.",
          "And the meta-lever: pick the builder whose pricing matches your usage shape. A freelancer shipping a site a week wants cheap generations; a restaurant that updates the menu twice a year wants cheap hosting. There is no universally cheapest builder, only the cheapest for your pattern.",
        ],
      },
      {
        heading: "What “free” really covers",
        paragraphs: [
          "Free tiers are genuine for learning the workflow, and some builders let you publish a simple site free with their subdomain and branding. For a business, free usually stops at: custom domain, removing the builder's badge, export, higher generation limits, and support from a human. Treat free as the test drive, not the vehicle — budget for the paid tier from the start and you will not be unpleasantly surprised.",
        ],
      },
      {
        heading: "A worked example: three budgets",
        paragraphs: [
          "To make this concrete, here are three realistic year-one budgets. The lean experiment: free builder tier, builder subdomain, no custom email — $0 out of pocket plus a weekend of your time. Suitable for validating an idea, not for a business card.",
          "The typical small business: $25/month builder plan ($300/year), $15 domain, $72/year for one business email inbox, plus a half-day of your time for briefing and review — roughly $400 in cash. This is where most readers of this article will land.",
          "The polished launch: everything above, plus $200–$500 of freelance help (copy polish and a design review pass) and $100 for photography or premium stock — roughly $700–$1,000. Still an order of magnitude below agency pricing, and the result is usually close enough that visitors cannot tell the difference.",
          "Notice that in all three budgets, the dominant cost is attention, not cash. The businesses that overspend on AI websites do not overspend on subscriptions — they overspend on months of indecision and revision rounds that a good brief would have prevented.",
        ],
      },
    ],
    faq: [
      {
        question: "What is a realistic year-one budget for an AI-built small business website?",
        answer:
          "Roughly $150–$800 all-in for most small businesses: a paid builder tier, domain, business email, and a few hours of your time. Content production (photography, logo) can add more if you have nothing to start with.",
      },
      {
        question: "Are AI credits or subscriptions cheaper?",
        answer:
          "Credits are cheaper if you build in bursts and then leave the site alone; subscriptions are cheaper if you revise continuously. Estimate your generations per month honestly — most people overestimate how often they will touch the site after launch.",
      },
      {
        question: "Does bringing my own API key really save money?",
        answer:
          "Usually yes, substantially, at volume — you pay the model provider's per-token rates instead of the builder's marked-up credits. For a single small site the savings are modest; for agencies or heavy iteration they are dramatic.",
      },
    ],
  },
  {
    slug: "ai-builder-vs-templates-vs-agency",
    title: "AI builder vs templates vs agency: an honest comparison",
    description:
      "Three ways to get a website, three different trade-offs. Compare AI website builders, template platforms, and agencies on cost, speed, quality, control, and who each option is actually right for.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 10,
    tags: ["Comparison", "Strategy"],
    intro: [
      "Almost every website project today chooses between three paths: an AI builder that generates the site from a prompt, a template platform you fill in yourself, or an agency that does it for you. Each has passionate advocates and each is genuinely the right answer for somebody — but for different somebodies, and the marketing for all three obscures the trade-offs.",
      "Here is the honest comparison: what each option costs, how long it takes, what the result is like, and how to tell which one fits your situation.",
    ],
    sections: [
      {
        heading: "The AI builder path",
        paragraphs: [
          "Cost: $0–$800 in year one for most small sites. Time: hours to days of your attention. You describe the site; the agent generates structure, copy drafts, and styling; you revise in plain language.",
          "Strengths: speed is the obvious one, but the underrated strength is iteration cost. Changing your mind is cheap — a sentence instead of a redesign quote. For founders validating ideas, that cheap iteration is worth more than the initial build. The output quality ceiling is high when the brief is good and the review is honest.",
          "Weaknesses: you are the quality control department. The builder will happily invent testimonials, get your prices wrong, and choose generic stock aesthetics unless you direct and check it. Complex custom functionality — memberships, marketplaces, intricate booking logic — stretches what prompt-driven generation handles well. And the result reflects your taste and diligence; there is no professional designer quietly fixing your bad decisions.",
          "Right for: founders validating, freelancers, small businesses with clear offers, anyone comfortable directing and reviewing. Wrong for: highly custom web applications, brands needing award-level art direction, teams with no one willing to own the review.",
        ],
      },
      {
        heading: "The template platform path",
        paragraphs: [
          "Cost: $150–$400/year typical (platform subscription plus domain). Time: a weekend to a few weeks of your evenings. You pick a template and fill in every box yourself.",
          "Strengths: predictability. What you see in the template gallery is close to what you get; there are no AI surprises. The platforms handle hosting, security, and updates invisibly, and their template quality — especially at the top end — is consistently professional. For standard sites (portfolio, restaurant, salon), the gap between a good template and a custom design is smaller than most people think.",
          "Weaknesses: sameness and the filling-in problem. Your site will structurally resemble thousands of others, and the actual work — writing every headline, choosing every image, configuring every section — falls entirely on you. Most template projects stall at 70% done because the remaining 30% is content you have not written. Customization hits walls: the thing you want is always one setting the platform does not expose.",
          "Right for: standard sites where the template already matches, owners who enjoy hands-on control, anyone who wants zero technical surprises. Wrong for: unusual layouts, heavy customization, people who will not write their own copy.",
        ],
      },
      {
        heading: "The agency path",
        paragraphs: [
          "Cost: $2,000–$25,000+ for a small business site; more for anything custom. Time: 4–12 weeks typically. Professionals handle strategy, design, copy, and build.",
          "Strengths: everything you are bad at gets done by someone good at it. A real designer, a real copywriter, and a developer who has shipped a hundred sites will produce a result beyond what the other paths reach — and they will ask you the questions you did not know to ask. For businesses where the website is the primary sales channel, this is often the highest-ROI option despite the price.",
          "Weaknesses: cost and speed, obviously — but also dependency. Every future change goes through someone else's queue and invoice. And agencies vary enormously; a bad agency delivers a $10,000 template. The selection process (portfolio review, references, a paid discovery phase) is itself real work.",
          "Right for: businesses where the site drives significant revenue, complex requirements, brands where design is the differentiator, teams with budget but no time. Wrong for: experiments, tight budgets, anyone who needs to iterate weekly.",
        ],
      },
      {
        heading: "The hybrid almost nobody considers",
        paragraphs: [
          "The best value for many projects is a hybrid: AI builder for the 80% (structure, draft copy, styling), then a freelancer for the 20% that needs a human eye (copy polish, custom sections, the pre-publish review). A few hundred dollars of freelance help on top of an AI build often reaches 90% of agency quality at 10% of agency cost.",
          "The key is sequencing: let the AI do the broad work first, then hire the human for refinement — not the reverse. Paying a designer to start from a blank page when an AI could have produced the draft is the expensive way around.",
        ],
      },
      {
        heading: "How to decide in ten minutes",
        paragraphs: [
          "Answer three questions. One: is the website an experiment or a commitment? Experiment → AI builder. Commitment with revenue on the line → agency or hybrid. Two: who will own quality control? If no one on your side will review carefully, do not choose the AI path — choose templates (predictable) or an agency (they review). Three: what is the cost of being wrong? A wrong choice on a brochure site costs a rebuild weekend; a wrong choice on your primary sales channel costs quarters.",
          "And revisit the decision yearly. The site that was right as an AI-built experiment may deserve an agency rebuild once it proves itself — that is success, not failure.",
        ],
      },
    ],
    faq: [
      {
        question: "Can an AI builder match agency quality?",
        answer:
          "For structure and competent design, often yes — especially with a good brief and honest review. For distinctive art direction, brand systems, and complex interactions, agencies still lead. The gap is narrowest for standard business sites and widest for flagship brand work.",
      },
      {
        question: "Which is fastest?",
        answer:
          "AI builders, by an order of magnitude: days versus weeks (templates) versus months (agencies). But “live” is not “finished” — budget review time honestly for every path.",
      },
      {
        question: "Which is cheapest over three years?",
        answer:
          "Usually AI builders or templates, unless the AI path leads to two rebuilds from poor early decisions. The cheapest option is the one you choose correctly the first time — which is why the ten-minute decision framework above matters more than the price list.",
      },
    ],
  },
  {
    slug: "landing-page-copy-that-converts",
    title: "Landing page copy that converts: free worksheet",
    description:
      "Write clearer landing page copy with a free worksheet, practical headline and CTA examples, honest proof checks, and a five-second test.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    dateModified: "2026-12-21",
    readingMinutes: 9,
    tags: ["Copywriting", "Marketing"],
    intro: [
      "AI website builders are good at layout and terrible at knowing what your business should say. The result is a familiar sight: a beautiful page with a headline like “Welcome to Excellence” and a button that says “Learn More” — copy that cost nothing to write and earns nothing in return.",
      "This guide is the copywriting layer AI cannot supply for you: a practical framework for headlines, subheads, proof, and calls to action, with before-and-after examples you can adapt. The free worksheet below turns your own facts into a draft you can test and export without an account.",
    ],
    sections: [
      {
        heading: "The job of each line",
        paragraphs: [
          "A landing page is not an essay; it is a sequence of small jobs. The headline's job is to make the right visitor keep reading — it has about three seconds. The subhead's job is to explain the headline's claim in concrete terms. The body sections handle objections in the order a skeptical visitor raises them. The call to action's job is to make the next step feel obvious and safe.",
          "Most weak copy fails because every line tries to do every job: headlines that explain, subheads that inspire, buttons that describe. Assign each line one job and judge it only on that job.",
        ],
      },
      {
        heading: "The five-second test",
        paragraphs: [
          "Before rewriting a single word, run this test: show the page to someone unfamiliar with the business for five seconds, then hide it and ask three questions — what does this business do, who is it for, and what should I do next? If they cannot answer all three, the top of the page is broken regardless of how polished it looks.",
          "Almost every failing page fails the same way: the headline is a slogan, the subhead is a mission statement, and the button is a mystery. The five-second test is ruthless because visitors are ruthless — they do not study your page, they scan it while deciding whether to stay. Design the top of the page for the scanner, not the reader: one clear claim, one concrete explanation, one obvious action.",
          "Run the test again after every rewrite. It takes a minute and it is the closest thing copywriting has to a unit test.",
        ],
      },
      {
        heading: "Headlines: specific beats clever",
        paragraphs: [
          "Compare: “Transform Your Digital Presence” versus “Sourdough baking classes in Pune — 12 seats every Saturday.” The first could be anyone; the second tells the right visitor, in one line, what, where, and the constraint that creates urgency. Specificity is doing the selling.",
          "A reliable headline formula: [what it is] + [who it is for] + [the outcome or constraint]. “Bookkeeping for freelancers — tax-ready books without the spreadsheet Sundays.” If your headline works with any business name swapped in, it is not finished.",
          "Avoid the three empty adjectives: innovative, premium, seamless. They appear on millions of pages precisely because they commit to nothing. Replace each with a fact: instead of “premium quality,” write “48-hour fermented, baked at 5am daily.” Facts persuade; adjectives decorate.",
        ],
      },
      {
        heading: "Subheads: translate the claim into mechanics",
        paragraphs: [
          "If the headline promises, the subhead explains how. “Sourdough baking classes in Pune” earns a subhead like: “A four-hour Saturday workshop: mix, shape, and bake two loaves to take home. All ingredients and tools provided — bring an apron.” Now the visitor can picture the experience, which is what moves them from interest to action.",
          "The test for a subhead: after reading headline plus subhead, can the visitor describe what happens next? If yes, the top of your page works. If they would still need to ask “but what do I actually get?”, keep rewriting.",
        ],
      },
      {
        heading: "Proof: the section AI wants to fake",
        paragraphs: [
          "This is where AI-built sites most often lie — and where your honest input matters most. Proof means: real customer quotes with real names, real numbers (customers served, years operating, rating with source), real logos of clients or press with permission, real photos of work, real guarantees with terms.",
          "Order proof by skepticism: put the strongest, most verifiable proof first. “4.9 from 212 Google reviews” beats a paragraph of adjectives. If you are new and have little proof, say so honestly and substitute transparency: “We are a two-person studio; every loaf is baked by one of us” is more persuasive than invented scale.",
          "Never let placeholder proof go live. An AI draft will cheerfully invent five testimonials — find them with a search for quotation marks around suspiciously polished sentences, and replace every one with something real or delete the section until you have it.",
        ],
      },
      {
        heading: "Calls to action: verbs, not wishes",
        paragraphs: [
          "“Learn more” and “Get started” are wishes, not instructions. A call to action should name the verb and reduce the fear: “Book Saturday's class — 3 seats left,” “Get the price list by email,” “See if we deliver to your area.” Each tells the visitor exactly what happens when they click.",
          "Match the commitment to the relationship. A first-time visitor will not “Buy now” but might “See examples.” Put the low-commitment action where strangers land and the high-commitment action where convinced readers arrive. And repeat the primary action: once near the top, once after the proof, once at the bottom. Visitors decide at different moments; be there for all of them.",
        ],
      },
      {
        heading: "The before-and-after",
        paragraphs: [
          "Before (hypothetical AI first draft, not a real business): Headline: “Welcome to Crumb & Craft — Artisan Baking Excellence.” Subhead: “We are passionate about delivering premium baked experiences.” Button: “Learn More.” Proof: three five-star quotes from people with stock-photo faces.",
          "After (hypothetical example, rewritten): Headline: “Sourdough baking classes in Pune — 12 seats every Saturday.” Subhead: “Mix, shape, and bake two loaves in four hours. Ingredients, tools, and lunch included — take home what you bake.” Button: “Reserve Saturday's seat — ₹1,800.” Proof: add a genuine review rating, source, and customer quotes only when you have permission and can verify them. Until then, leave this section blank.",
          "Same page, same design, same business. The only change is that every line now does its job with facts instead of decoration. That is the entire secret of copy that converts, and it is the layer no AI can write for you — because the facts live in your business, not in the model.",
        ],
      },
    ],
    faq: [
      {
        question: "How long should landing page copy be?",
        answer:
          "As long as the objections take to answer — usually 400 to 1,200 words for a service page. Short pages convert when the offer is simple and trust is already established; complex or expensive offers need more proof and explanation.",
      },
      {
        question: "Can I let the AI write all the copy?",
        answer:
          "Let it draft, never let it publish unchecked. AI is good at sentence structure and bad at facts, taste, and knowing what actually persuades your specific customers. Treat its draft as a junior copywriter's first attempt: useful raw material, not finished work.",
      },
      {
        question: "What is the single highest-impact copy change?",
        answer:
          "Rewriting the headline and the primary button with specific facts. Those two lines get more eyeballs than the rest of the page combined, and most AI drafts leave them generic.",
      },
    ],
  },
  {
    slug: "website-mistakes-small-businesses-make",
    title: "9 website mistakes small businesses make (and how to fix each one)",
    description:
      "The same nine mistakes appear on most small business websites: missing contact info, stock-photo sameness, dead buttons, and more. Each with a concrete fix you can apply today.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 10,
    tags: ["Strategy", "Checklist"],
    intro: [
      "After reviewing hundreds of small business websites, the same mistakes recur with remarkable consistency — and most of them are not design problems. They are trust problems, clarity problems, and maintenance problems, which means they are cheap to fix once you see them.",
      "Here are the nine, in rough order of how much business each one costs, with the concrete fix for each.",
    ],
    sections: [
      {
        heading: "Why these nine",
        paragraphs: [
          "A note on how this list was built: these are not theoretical best practices. They are the issues that come up again and again in real site reviews — the patterns visible across industries, from restaurants to consultants to trades. Each one was chosen because it is common, because it measurably costs business, and because the fix is within reach of a non-technical owner in an afternoon or less.",
          "As you read, keep a running list of which ones apply to your site. Most owners will recognize three or four immediately. That recognition is the valuable part — the fixes themselves are straightforward.",
        ],
      },
      {
        heading: "1. No clear next step",
        paragraphs: [
          "The most expensive mistake: a visitor who is convinced but cannot figure out what to do next. The page ends without a booking link, the phone number is on a different page, the “contact us” goes to a form nobody checks. Every page should answer “what now?” within seconds — one primary action, visible without scrolling, repeated at the bottom.",
          "Fix: pick the single most valuable action, put it in the header of every page, and test it yourself monthly. If the action is a form, submit a test entry and confirm it arrives.",
        ],
      },
      {
        heading: "2. Contact information that is hard to find (or wrong)",
        paragraphs: [
          "Phone number buried three clicks deep. An email address that bounces. Opening hours from 2019. For local businesses, this is not a minor flaw — a large share of visitors come specifically for the phone number or address, and if they cannot find it in ten seconds they call the competitor.",
          "Fix: put phone, email, address, and hours in the footer of every page and on a dedicated contact page. Check them quarterly. Put the phone number in the header on mobile, where most “call now” intent lives.",
        ],
      },
      {
        heading: "3. Stock-photo sameness",
        paragraphs: [
          "The smiling headset team, the handshake, the wheat field at golden hour. Visitors have seen these images ten thousand times and have learned to see through them — stock imagery does not build trust, it signals that there was nothing real to show.",
          "Fix: replace the three most prominent images with real ones: your premises, your people, your actual work. Phone photos of the real thing outperform professional stock every time. If you must use stock, choose the least generic options and never for testimonials or team members.",
        ],
      },
      {
        heading: "4. Copy that says nothing",
        paragraphs: [
          "“We are committed to excellence and customer satisfaction.” Every business claims this; no customer has ever chosen a business because of it. Empty copy wastes the visitor's attention — the scarcest resource on your site.",
          "Fix: replace each empty claim with a fact. “Committed to excellence” becomes “4.9 average from 212 Google reviews.” “Years of experience” becomes “Baking since 2016.” Facts are shorter than adjectives and infinitely more persuasive.",
        ],
      },
      {
        heading: "5. Dead buttons and broken forms",
        paragraphs: [
          "The button that goes nowhere. The form that submits into the void. The booking link to a page that no longer exists. Nothing destroys trust faster than an action that fails — the visitor did what you asked and the site broke its promise.",
          "Fix: click every button and submit every form quarterly, on desktop and phone. Better: set up a monthly five-minute check. This is the highest-ROI maintenance task in existence.",
        ],
      },
      {
        heading: "6. No proof",
        paragraphs: [
          "No reviews, no testimonials, no examples of work, no numbers — just claims. Visitors in 2026 assume unverified claims are marketing; they are looking for evidence, and its absence is itself evidence.",
          "Fix: add the proof you already have. Google reviews with a link, two or three named testimonials, before-and-after photos, client names you may mention. Start with whatever exists — even modest real proof beats impressive absent proof.",
        ],
      },
      {
        heading: "7. Designed for desktop, broken on phones",
        paragraphs: [
          "Over half of small-business website traffic is mobile, yet many sites are still reviewed only on the owner's laptop. Text that requires zooming, buttons too small to tap, menus that do not open, forms that are unusable — each is a lost customer who will not complain, just leave.",
          "Fix: review the entire site on a real phone, not a resized browser window, before every publish. Pay special attention to the menu, the contact actions, and any form.",
        ],
      },
      {
        heading: "8. Stale content",
        paragraphs: [
          "The “upcoming events” from last year. The team page showing someone who left in 2023. The copyright notice from 2021. Stale content tells visitors the business might be closed — or at least that nobody is paying attention.",
          "Fix: put a quarterly calendar reminder to walk the site. Update hours, prices, team, and news. Remove pages for things you no longer do rather than leaving them to rot.",
        ],
      },
      {
        heading: "9. No way to measure anything",
        paragraphs: [
          "No analytics, no search console, no idea which pages anyone reads. Without measurement, every redesign decision is a guess, and the same mistakes get repeated because nobody knows they are mistakes.",
          "Fix: install basic analytics and connect Search Console on day one. Once a quarter, look at three numbers: where visitors come from, which pages they read, and where they leave. That is enough to guide every content decision.",
        ],
      },
    ],
    faq: [
      {
        question: "Which mistake should I fix first?",
        answer:
          "In this order: broken actions (dead buttons, forms), then contact information accuracy, then the clear next step. Those three are about the site working at all; design polish comes after.",
      },
      {
        question: "How often should I audit my site for these?",
        answer:
          "Quarterly for content accuracy and dead links; monthly for the critical actions (forms, booking, phone). Put both on a calendar — “when I notice” means never.",
      },
      {
        question: "Do these apply to AI-built websites too?",
        answer:
          "Especially. AI builders are prone to mistakes 1, 4, and 6 — vague calls to action, empty copy, and invented proof. The pre-publish review is where you catch the ones the AI introduced.",
      },
    ],
  },
  {
    slug: "what-is-vibe-coding",
    title: "What is vibe coding? A plain-English explainer",
    description:
      "Vibe coding means describing software in plain language and letting AI write it. What it is, what it is good for, where it breaks down, and how to do it well.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 8,
    tags: ["Explainer", "AI"],
    intro: [
      "“Vibe coding” started as a joke and became a job description. The term describes a way of building software where you describe what you want in plain language — the vibe — and an AI agent writes the actual code, which you may never read. It sounds like magic and, within limits, it works surprisingly well.",
      "This article explains what vibe coding actually is, what it is genuinely good for, where it breaks down, and how to do it without painting yourself into a corner.",
    ],
    sections: [
      {
        heading: "The idea in one paragraph",
        paragraphs: [
          "Traditional coding: you write precise instructions in a programming language, and the computer follows them exactly. Vibe coding: you describe the outcome in natural language — “a booking page for my yoga studio with class times and a pay button” — and an AI agent figures out the implementation: the files, the code, the styling, the wiring. You judge the result by using it, not by reading it, and you iterate by describing changes: “make the class times bigger on phones.”",
          "The shift is from specifying how to specifying what. You supply intent, taste, and facts; the agent supplies syntax, boilerplate, and the thousand micro-decisions that make software tedious to write by hand.",
        ],
      },
      {
        heading: "What it is genuinely good at",
        paragraphs: [
          "Vibe coding excels at four things. First, prototypes and MVPs: going from idea to something clickable in an afternoon, which changes what ideas are worth testing. Second, standard websites and landing pages: the patterns are well understood, and AI reproduces them reliably. Third, internal tools and dashboards: the audience is forgiving and the requirements are functional. Fourth, iteration speed: “move the pricing above the testimonials” is a sentence, not a sprint.",
          "The common thread: domains where the requirements are communicable in words and the cost of being slightly wrong is low. If you can describe it and judge it by looking at it, vibe coding is probably the fastest path.",
        ],
      },
      {
        heading: "Where it breaks down",
        paragraphs: [
          "The failures are predictable. Novel, complex logic — custom algorithms, intricate state, unusual integrations — is where natural language gets ambiguous and the agent starts guessing. “Handle the refund edge cases” is not a specification; it is a wish, and the gap between the wish and correct behavior is where bugs live.",
          "Security and correctness are the second boundary. An agent will happily write authentication that looks right and is subtly wrong. Anything involving money, personal data, or access control needs either real engineering review or a platform that handles those parts for you — which is why the best vibe-coding tools keep payments and auth as managed services rather than generated code.",
          "The third boundary is scale of understanding. An agent can hold a small project in its working context; a large, long-lived codebase accumulates decisions no prompt fully captures. Vibe coding a 50-page marketing site is delightful; vibe coding a banking system is negligence.",
        ],
      },
      {
        heading: "How to vibe code well",
        paragraphs: [
          "The practitioners who get great results share habits. They start with a written brief, not a one-liner — the same briefing discipline that improves any AI output. They build in small increments and check each one, rather than requesting the entire application at once. They keep the human as the reviewer of facts, taste, and edge cases, and let the AI own syntax and structure.",
          "They also know when to stop vibing. The moment a requirement needs precision — “refunds must settle within the payment provider's window and never double-process” — they switch from vibes to specification, writing the requirement carefully or bringing in an engineer. Vibe coding is a power tool, and like all power tools it rewards respect for its limits.",
          "Finally, they keep the output. Prefer tools that produce real, exportable code over ones that lock the result inside a platform. The vibe got you here; the files make sure you can leave.",
        ],
      },
      {
        heading: "Vibe coding vs. traditional development",
        paragraphs: [
          "This is not a replacement story. Professional developers are not going away — someone has to build the AI tools, review the critical paths, and handle the systems where correctness matters more than speed. What vibe coding replaces is the blank page: the weeks of boilerplate and scaffolding that used to stand between an idea and its first working version.",
          "The realistic division of labor: vibe coding for exploration, prototypes, content sites, and internal tools; traditional engineering for core systems, security boundaries, and anything where a subtle bug costs real money. Many teams now do both — vibe the prototype on Monday, hand the validated concept to engineers on Friday.",
        ],
      },
      {
        heading: "The economics of vibe coding",
        paragraphs: [
          "The economic argument is what turned vibe coding from a curiosity into a movement. A simple business website that cost $3,000 and three weeks from a freelancer can now be prototyped in an afternoon for the price of a subscription. That 100x reduction in the cost of the first version changes which projects are worth starting: the landing page for an unproven idea, the internal dashboard for a five-person team, the portfolio for a student — all previously “not worth the effort” and now trivially cheap to attempt.",
          "But the economics cut both ways. When creation is cheap, the scarce resources become judgment and attention: deciding what to build, reviewing what was built, maintaining what survives. The winners in the vibe-coding era are not the people who generate the most — they are the people with the clearest sense of what is worth generating and the discipline to review it properly.",
          "There is also a second-order effect worth naming: as AI-generated sites proliferate, distinctiveness becomes more valuable, not less. When everyone can generate a competent website, the sites that stand out are the ones with genuine voice, real photography, and original thinking — the human inputs that cannot be prompted into existence. Vibe coding commoditizes the average and raises the premium on the exceptional.",
        ],
      },
    ],
    faq: [
      {
        question: "Do I need to know how to code to vibe code?",
        answer:
          "No — that is the point. You need to know what you want, be able to judge the result, and describe changes clearly. Domain knowledge (what makes a good booking flow, what your customers need) matters far more than syntax.",
      },
      {
        question: "Is vibe-coded software reliable?",
        answer:
          "As reliable as its review process. Vibe-coded prototypes with no review are demos; vibe-coded sites with careful human review of facts, flows, and edge cases can be production-quality for appropriate use cases.",
      },
      {
        question: "Will vibe coding replace web developers?",
        answer:
          "It is replacing the commodity end of web production — simple sites assembled from known patterns — while increasing demand for engineers who can handle what AI cannot: novel systems, security, and scale. The middle is being renegotiated, not eliminated.",
      },
    ],
  },
  {
    slug: "maintaining-your-ai-built-website",
    title: "AI website maintenance: free release checklist",
    description:
      "Maintain your AI-built website with a free release checklist: test the critical path, save evidence, review changes, and plan a safe rollback.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    dateModified: "2026-12-21",
    readingMinutes: 9,
    tags: ["Maintenance", "Workflow"],
    intro: [
      "The most dangerous sentence in web projects is “the website is done.” A website is a living business asset: prices change, people join and leave, links rot, platforms update, and competitors improve. An AI-built site needs the same maintenance as any other — the good news is that AI makes most maintenance tasks dramatically easier, if you have a routine.",
      "This is that routine: what to check weekly, monthly, and quarterly, and how to make changes through your AI builder without breaking the parts that already work. Use the release checklist below before publishing a change, then download your test record.",
    ],
    sections: [
      {
        heading: "The weekly five minutes",
        paragraphs: [
          "Once a week, spend five minutes on the critical path: open the site on your phone, tap the primary action, and confirm it works. Glance at any form submissions or booking notifications — silence from a form that used to bring enquiries is the earliest warning that something broke.",
          "This sounds trivial because it is trivial, and that is why nobody does it until something has been broken for a month. Put it on a recurring calendar event. The weekly check catches the failures that cost money: the payment button that stopped working after an update, the contact form delivering to an inbox nobody monitors.",
        ],
      },
      {
        heading: "The monthly half hour",
        paragraphs: [
          "Once a month, do the content pass: are prices, hours, team members, and offers still accurate? Remove or update anything stale — a “new” banner from six months ago actively harms credibility. Check the analytics you set up at launch: which pages get traffic, where visitors drop off, what people search for on the site.",
          "This is also the moment for one small improvement driven by evidence. The analytics say visitors read the pricing page but rarely click through? That is next month's experiment: clarify the pricing page's call to action, wait, measure. Monthly compounding beats annual redesigns.",
          "Review the builder's changelog or update notes if your platform publishes them. AI builders evolve fast; a feature added last month (better forms, new integrations) might solve a problem you worked around at launch.",
        ],
      },
      {
        heading: "The quarterly hour",
        paragraphs: [
          "Every quarter, do the full walkthrough: every page, every link, every form, on desktop and phone. Check that the SSL certificate is valid, the domain auto-renews, and the analytics still collect. Review the backup situation — can you restore the site if the platform has a bad day? If you can export the code, keep a quarterly copy somewhere you control.",
          "Quarterly is also when you ask the strategic question: is the site still doing its one job? Businesses evolve; the site built for last year's offer may be selling something you barely do anymore. A quarterly review keeps the site aligned with the business instead of slowly fossilizing.",
        ],
      },
      {
        heading: "Making changes with AI without breaking things",
        paragraphs: [
          "The fear every AI-site owner develops: “if I ask for a change, will it wreck the parts that work?” The answer depends on how you ask. Four rules keep revisions safe:",
        ],
        bullets: [
          "One change per message. “Make the headline shorter” is safe; “redesign the homepage, change the colors, and add a blog” is where regressions breed.",
          "Name what must not change. “Update the pricing table; keep the header, footer, and all other sections exactly as they are.” Explicit preservation beats assumed preservation.",
          "Check the preview before accepting. Every decent builder shows the change before it is final — actually look at it, on mobile too, before moving on.",
          "Use version history or checkpoints before big changes. If the builder offers undo or snapshots, take one before structural work. The five seconds it costs have saved countless hours.",
        ],
      },
      {
        heading: "A real failure caught before declaring a build complete",
        paragraphs: [
          "In a private Black Whole Normal Agent QA exercise on December 21, 2026, the initial build produced malformed files. The preview opened, but its counter stayed at 0 after a click. A page that renders is not proof that its interactions work.",
          "The agent repaired the files and the final checks passed. A second actual click moved the counter from 0 to 1. The lesson is narrow but useful: test an observable action, record its before-and-after result, and re-run that same action after a repair. This was one internal test, not a guarantee that all generated sites work.",
          "Apply the same method to your own critical path. For a contact form, record whether a safe test submission arrives at the intended destination. For a booking interface, verify that the selected time is reflected in the next step without creating a real booking. Do not use live payment methods to test checkout.",
        ],
      },
      {
        heading: "When to rebuild instead of revise",
        paragraphs: [
          "Sometimes the right maintenance is a rebuild. The signals: the site's structure no longer matches the business (you pivoted), accumulated revisions have made the design incoherent, the underlying platform or templates are generations behind, or every small change feels fragile.",
          "The good news unique to AI builders: rebuilds are cheap. With your brief, content, and assets from the first build, a fresh generation informed by everything you learned often takes an afternoon — versus the weeks a traditional rebuild required. Do not let sunk cost keep a struggling site on life support; sometimes the bravest maintenance is starting the file over with better instructions.",
        ],
      },
      {
        heading: "What to do when something breaks",
        paragraphs: [
          "Despite the routine, things will break — usually at the worst moment. Have a plan before you need it. First, do not panic-edit: a flustered 2am revision often compounds the problem. Second, identify the blast radius: is one page affected or the whole site? Is it content (wrong price showing) or function (form not submitting)? Content problems can wait for morning; broken core functions cannot.",
          "Third, use your safety nets in order: undo the last change if the builder supports it, restore from your quarterly export or backup, and only then start diagnosing. Fourth, if the problem is on the builder's side — publishing stuck, preview not loading — check their status page and contact support with the project name, what you were doing, and when it started. That information resolves tickets in one exchange instead of five.",
          "After any incident, write down what happened and what fixed it — two sentences in a notes file. The next incident will rhyme with this one, and your future self will be grateful for the record.",
        ],
      },
    ],
    faq: [
      {
        question: "How much time does website maintenance really take?",
        answer:
          "About five minutes weekly, thirty minutes monthly, and an hour quarterly for a typical small business site — plus whatever improvement experiments you choose to run. The expensive version is neglecting it for a year and then doing emergency surgery.",
      },
      {
        question: "Will AI updates break my customizations?",
        answer:
          "They can, which is why the one-change-per-message rule and pre-change checkpoints matter. Builders that version your project make this safe; if yours does not, export a copy before big changes so you always have a fallback.",
      },
      {
        question: "Should I still back up an AI-built site?",
        answer:
          "Yes. Export the code or use the builder's backup feature on a schedule you will actually keep — quarterly is fine for most small sites. Platforms are reliable until they are not, and your site is too valuable to exist in exactly one place.",
      },
    ],
  },
  {
    "slug": "vibe-coding-floor-builder-game-agent-superagent",
    "title": "Vibe coding is the floor, not the product: builder, game agent, and an agent with real context",
    "description": "Most AI builders stop at one generated page. Here is what changes when the same platform also ships a game agent and an assistant that holds real context — files, memory, connectors — and why the difference shows up the moment your project gets complicated.",
    "date": "October 30, 2026",
    "datePublished": "2026-10-30",
    "readingMinutes": 8,
    "tags": [
      "Product",
      "Agents",
      "Vibe coding"
    ],
    "intro": [
      "Vibe coding did something genuinely new: it removed the syntax step between an idea and a working page. You describe a site, you get a site. That is a real unlock, and it is now table stakes — every serious builder can do it, and the demos all look the same.",
      "The demos stop looking the same on day four, when the site has become a project. There are files you did not write, a database with real rows in it, a domain that has to keep serving visitors while you edit, and a bug that only appears on one route. At that point the interesting question is no longer how good the first generation looked. It is whether the tool can hold context and take action. That is the line we built Black Whole around, and it is why the product is three systems rather than one prompt box."
    ],
    "sections": [
      {
        "heading": "What one-shot generation actually gives you",
        "paragraphs": [
          "A single-shot generator is a very good first draft machine. It reads your prompt, predicts a plausible site, and renders it. The output is often beautiful, and for a brochure page that nobody will edit again, it is enough.",
          "The limits are structural rather than a matter of model quality. A one-shot system has no durable model of your project, so every new request is interpreted against a fresh guess about what already exists. It has no way to verify its own work, so a change that breaks a route looks identical to a change that works until a real visitor arrives. And it usually cannot reach outside itself — no repository, no database, no analytics, no email — which means anything that involves the rest of your stack has to be done by hand.",
          "None of that is a criticism of vibe coding. It is a description of where the category ends and where a platform begins."
        ]
      },
      {
        "heading": "Product one: the builder that writes files and checks them",
        "paragraphs": [
          "On Black Whole the build pipeline is explicit: your prompt is turned into a plan, the plan is turned into real files in a real project, the agent verifies its own work, and only then does publishing happen. The split-view editor opens after the build passes its own checks rather than showing you a half-finished preview and calling it done.",
          "The verification step is the part people underestimate. Generation is cheap; knowing whether the generated thing works is expensive. An agent that can look at its own output — does the route render, does the component compile, is the asset referenced correctly — catches the class of mistakes that otherwise becomes your weekend.",
          "The practical difference: you spend your attention on what the site says, not on whether it is wired together. That is the only sense in which a builder should be described as autonomous."
        ]
      },
      {
        "heading": "Product two: the game agent, where the rules are stricter",
        "paragraphs": [
          "Games are a useful stress test because they fail differently from websites. A website can be slightly wrong and still be usable; a game that is slightly wrong is unplayable. Frame timing, input handling, collision boundaries, and restart logic all have to survive a real player pressing things quickly.",
          "That is why a game agent cannot be the website builder with a different template. It needs a runtime that can hold game state, a preview loop fast enough to judge feel rather than just appearance, and an agent that can iterate on mechanics from your description — faster movement, harder difficulty curve, a scoring rule that actually rewards skill.",
          "Building a playable game from a prompt is the clearest demonstration of the difference between generating something that looks right and generating something that behaves right. If a tool can do the second, it can be trusted with the first."
        ]
      },
      {
        "heading": "Product three: the Superagent, and what \"real context\" means",
        "paragraphs": [
          "An assistant without context is a text generator with good manners. It can suggest a fix for your deploy because it has read about deploys; it cannot look at your deploy. Real context is the difference, and it is concrete rather than mystical.",
          "Four things make context real. First, workspace files: the agent can read and write the project it is working on instead of talking about a project in the abstract. Second, memory: preferences and decisions survive the conversation, so you stop re-explaining your stack every session. Third, connectors: authorized access to the services that actually hold your work — your repository, your database, your inbox — with the permissions you granted and nothing wider. Fourth, verification: the agent reads back what happened before it claims a result, and tells you when it could not confirm something.",
          "That combination changes the shape of a request. \"My site looks broken on mobile\" stops being a conversation about possibilities and becomes a session where the agent opens the code, finds the overflow that only appears under a narrow viewport, changes it, checks the build, and reports the commit. The value is not that it can type faster than you. It is that it can act on your actual project instead of an imagined one.",
          "Checkpoints matter here too. Every meaningful change can be snapshotted, so a bad direction is one restore away instead of an archaeology project. Autonomy without a rollback is just risk with better marketing."
        ]
      },
      {
        "heading": "Why three products beat one prompt box",
        "paragraphs": [
          "It is tempting to read this as a feature list. It is really an argument about surfaces. A marketing page, a game, and an ongoing project assistant have different failure modes, different review needs, and different definitions of done. Collapsing them into one input field forces the user to absorb that complexity instead of the product.",
          "The split shows up in the interface: the public site is for deciding whether to trust the tool, and it stays fast and readable; the signed-in app is for doing the work, and it can be dense because you are there to work. Confusing those two surfaces is the most common design mistake we see in AI builders right now — marketing pages that behave like dashboards, and dashboards that behave like landing pages."
        ]
      },
      {
        "heading": "A checklist for judging any AI builder, including this one",
        "paragraphs": [
          "Claims in this category are cheap, so here is what to actually test before you commit a project to a tool:"
        ],
        "bullets": [
          "Can it show you the file it edited? If the change is only described in chat, you cannot review it.",
          "Can it verify its own work before publishing, and does it tell you when verification failed?",
          "Does it remember your stack, naming, and decisions between sessions, or do you re-brief it every time?",
          "Can it reach the services your project actually depends on, with scoped permissions you granted and can revoke?",
          "What happens at publish? Custom domains, HTTPS, redirects, and the difference between a preview URL and a live site are where most builders quietly stop.",
          "Can you undo? Checkpoints or version history are the difference between experimenting and gambling."
        ],
        },
      {
        "heading": "What this means if you are starting today",
        "paragraphs": [
          "Start with the smallest real thing: one page, one audience, one action. Let the builder produce it, then edit it in plain language and watch whether the tool keeps its own story straight. The moment you stop correcting the same mistakes, you have found a platform rather than a demo.",
          "Then push it into territory that one-shot tools avoid — connect a repository, add a game, ask the agent to check a page it has never seen before. That is where the difference between a generator and a system becomes obvious, and where the work you are actually trying to do lives."
        ]
      }
    ],
    "faq": [
      {
        "question": "Is Black Whole only a vibe coding tool?",
        "answer": "No. Vibe coding is how work starts here, not what the platform is. Alongside the website builder there is a game agent that produces playable games from a prompt, and a superagent that works with real context — project files, saved memory, and connectors you authorize — so it can take actions and verify them instead of only suggesting them."
      },
      {
        "question": "What does \"real context\" actually mean in practice?",
        "answer": "It means the agent can read the files in your project, remember your preferences across sessions, use services you have connected, and check the result of what it did before telling you it is done. Without those four, an agent is guessing about your project rather than working on it."
      },
      {
        "question": "Can the game agent build something actually playable, not just a demo?",
        "answer": "That is the requirement it is held to. Games are a stricter test than websites because broken mechanics are immediately visible to a player, so the agent iterates on behaviour — movement, difficulty, scoring, restart — rather than only on how the screen looks."
      },
      {
        "question": "Do I need to connect anything to use the agent?",
        "answer": "No. You can build, publish, and edit without connecting a single service. Connectors are opt-in and scoped to what you grant, and you can revoke them at any time in settings."
      }
    ]
  },
  {
    "slug": "ai-agent-changed-live-site",
    "dateModified": "2026-11-29",
    "title": "Review a homepage edit with a Black Whole checkpoint",
    "description": "A worked review exercise using a headline change, a preview link and the published page.",
    "date": "October 28, 2026",
    "datePublished": "2026-10-28",
    "readingMinutes": 2,
    "tags": [
      "DevOps",
      "AI Engineering"
    ],
    "intro": [
      "Suppose a workshop changes its Saturday class to Sunday. The homepage, enquiry link and published page each need a separate check. Here is a small edit you can use to practise before changing a customer site."
    ],
    "sections": [
      {
        "heading": "Record the starting point",
        "paragraphs": [
          "Open the published homepage in a private window. Write down the heading, the destination of the enquiry link and the wording of the schedule. In the workspace, find the checkpoint immediately before your edit. Its timestamp is what lets you distinguish this version from an earlier redesign."
        ]
      },
      {
        "heading": "Give the agent a narrow change",
        "paragraphs": [
          "Ask it to replace Saturday with Sunday in the visible class schedule and leave the enquiry address alone. Open the preview at phone width, read the full sentence and activate the enquiry link. A correct weekday next to an obsolete email subject still gives the visitor the wrong instructions."
        ]
      },
      {
        "heading": "Check the copy visitors receive",
        "paragraphs": [
          "After publishing, open the same public address in a fresh tab. Compare the schedule and enquiry destination with your notes. If the preview is correct and the public schedule is old, inspect the publish status before editing the text again. If you restore a checkpoint, check both surfaces again. A restored workspace and a published release are separate observations."
        ]
      }
    ],
    "faq": []
  },
  {
    "slug": "godot-web-export-bundle-size-2026",
    "dateModified": "2026-11-29",
    "title": "Measuring the files in a Godot web export",
    "description": "Work out whether the engine, scene assets or network transfer accounts for the size of a game.",
    "date": "October 29, 2026",
    "datePublished": "2026-10-29",
    "readingMinutes": 2,
    "tags": [
      "Game Development",
      "Web Performance"
    ],
    "intro": [
      "Black Whole’s published export notes list a roughly 38 MB engine binary, a 6.4 KB project pack and a 274 KB JavaScript loader for a small scene. Those are file sizes. A player’s wait also depends on delivery and startup."
    ],
    "sections": [
      {
        "heading": "Find the large file before editing the scene",
        "paragraphs": [
          "In the export directory, sort files by size. The .wasm file contains the engine runtime. The .pck file carries project data such as scene resources. In the documented example, even removing the entire small pack would barely change the total. For a game with large textures, measure the pack again before assuming the engine still dominates."
        ]
      },
      {
        "heading": "Record a cold and a warm load",
        "paragraphs": [
          "Open the public game with the browser Network panel recording. Disable the cache, reload, and record transferred bytes for the loader, runtime and pack. Note the first moment a key press or tap moves the player. Repeat with caching enabled. Use the same device and connection for both runs."
        ]
      },
      {
        "heading": "Interpret the result",
        "paragraphs": [
          "If the runtime dominates transferred bytes on a cold load, inspect its Content-Encoding response header. If transfer finishes promptly but the first input takes much longer, record a performance trace around startup. Keep device, cache state and elapsed time with your notes so someone else can repeat the comparison."
        ]
      }
    ],
    "faq": []
  },
  {
    "slug": "npm-ci-build-failures-ai-platforms",
    "dateModified": "2026-11-29",
    "title": "Diagnosing a clean-install failure in Black Whole CI",
    "description": "Follow the same install, type-check, regression and build steps used by the repository.",
    "date": "October 30, 2026",
    "datePublished": "2026-10-30",
    "readingMinutes": 2,
    "tags": [
      "Node.js",
      "CI/CD"
    ],
    "intro": [
      "The Black Whole workflow starts its TypeScript, regression and production-build jobs on fresh runners. Each runs npm ci first. When all three stop at that command, the first install log usually gives a more precise lead than the three red job names."
    ],
    "sections": [
      {
        "heading": "Read the first failing command",
        "paragraphs": [
          "Find the earliest npm error in the install step. A message that package.json and package-lock.json disagree points to dependency resolution. A registry timeout or a native-module compile error points elsewhere. Save the package name, requested version and error text before changing the lockfile."
        ]
      },
      {
        "heading": "Compare the dependency change",
        "paragraphs": [
          "Review the manifest and lockfile together in the commit that first failed. If an intended dependency edit has no matching resolution, use the repository’s Node 20 environment in a clean working copy and run npm install --package-lock-only. Inspect the resulting diff for unrelated dependency changes before committing it."
        ]
      },
      {
        "heading": "Repeat the workflow",
        "paragraphs": [
          "In the clean working copy run npm ci --no-audit --no-fund. Once installation finishes, run npx tsc --noEmit, npx vitest run and npm run build. Record which step first fails. A TypeScript error after a successful install gives you a new, narrower problem to investigate."
        ]
      }
    ],
    "faq": []
  },
  {
    "slug": "why-ai-agents-lose-context",
    "dateModified": "2026-11-29",
    "title": "What a Black Whole checkpoint remembers",
    "description": "Understand the difference between restored files, conversation rows and saved agent memory.",
    "date": "October 31, 2026",
    "datePublished": "2026-10-31",
    "readingMinutes": 2,
    "tags": [
      "AI Engineering",
      "Software Architecture"
    ],
    "intro": [
      "A project can reopen with the right files and still lack the conversation that explains a decision. Black Whole stores a file snapshot and can attach a separate context snapshot. Knowing which one you have changes how you resume a build."
    ],
    "sections": [
      {
        "heading": "Read the context snapshot",
        "paragraphs": [
          "The checkpoint implementation records a capture time, a prompt excerpt, project conversation rows and saved memory rows. Conversation rows are filtered to the project and user. The memory query is scoped to the user and carries an agent identifier, so a memory item alone does not establish which file a project changed."
        ]
      },
      {
        "heading": "Know the capture limits",
        "paragraphs": [
          "The implementation requests up to 300 conversation rows and 300 memory rows. A message’s structured parts can be omitted if their serialized form exceeds 100,000 characters. Older checkpoints can contain files only. Context capture can also fail while the file checkpoint remains usable."
        ]
      },
      {
        "heading": "Resume from a fact you can verify",
        "paragraphs": [
          "Suppose a checkout button must continue opening the existing enquiry form. After restoring, locate the button in the restored project and follow its destination in preview. Put the verified route and expected result in the next brief. That gives the next edit a concrete acceptance check even when an earlier conversation is missing."
        ]
      }
    ],
    "faq": []
  },
  {
    "slug": "adsense-low-value-content-ai-built-sites",
    "dateModified": "2026-12-03",
    "title": "What we found in Black Whole’s public content review",
    "description": "A page-level audit of repeated paragraphs, conflicting plan descriptions and the links readers follow.",
    "date": "October 30, 2026",
    "datePublished": "2026-10-30",
    "readingMinutes": 3,
    "tags": [
      "AdSense",
      "Publishing"
    ],
    "intro": [
      "On November 29, 2026, a signed-out check of blackwhole.online found readable pages and a more specific problem inside four engineering articles. The AdSense notice named low-value content without identifying individual URLs. These are observations about the site."
    ],
    "sections": [
      {
        "heading": "Inspect the paragraphs that people read",
        "paragraphs": [
          "A sentence about reproducible cloud builds appeared 14 times in the lockfile article. A sentence about preserving architectural knowledge appeared 14 times in the agent-memory article. The Godot article repeated one performance sentence 12 times and the live-edit article repeated one verification sentence eight times. Some paragraphs stopped in the middle of a sentence."
        ]
      },
      {
        "heading": "Follow promises back to the evidence",
        "paragraphs": [
          "The examples page advertised first-playable timings and before-and-after transfer measurements. The linked material gave export file sizes and instructions for measuring delivery. File size cannot tell a reader how many seconds a player waited. We revised the descriptions to identify the available figures and how to run a timing check."
        ]
      },
      {
        "heading": "Compare the route a new visitor takes",
        "paragraphs": [
          "The homepage gave a different build cost from the pricing page. The getting-started guide described custom domains as part of Free, while the plan catalog listed the hosted custom-domain feature under Pro. We changed the introductory material to point readers to the maintained plan details."
        ]
      },
      {
        "heading": "Try the promise on the homepage",
        "paragraphs": [
          "On 3 December we opened the public studio signed out at a 390-pixel phone width. We chose the warmer-background suggestion and compared the preview document before and after the success message. The two documents were identical. The Publish control then claimed it had published a preview without returning an address. A visitor could read plenty of pages and still leave without the promised result.",
          "The pottery timetable now has a public starter and a local editor. A repeatable check is to add the Sunday evening class, switch to Sunday and count three entries. Download the edited HTML and repeat that check with your network connection off. The unedited starter should still contain two Sunday classes. This also checks that one visitor’s edits leave the shared example intact."
        ]
      },
      {
        "heading": "How to repeat this audit",
        "paragraphs": [
          "Open an article from the examples page while signed out. Search the page for a complete sentence from the middle of a paragraph and inspect each match. Follow the article back to its listing and check whether the promised example, number or procedure is present. Finally, check the published URL after deployment. Repository changes and review eligibility alone cannot establish an approval outcome."
        ]
      }
    ],
    "faq": []
  },
  {
    "slug": "serving-a-38mb-wasm-build",
    "title": "Serving a 38 MB wasm bundle without wrecking page speed",
    "description": "What a Godot WebGL export actually weighs, why the MIME type matters, how compression changes the numbers, and how to prove a deploy shipped the assets.",
    "date": "October 31, 2026",
    "datePublished": "2026-10-31",
    "readingMinutes": 6,
    "tags": [
      "Web Performance",
      "Hosting"
    ],
    "intro": [
      "A browser game built in Godot does not ship as a script tag. The web export writes a directory containing a JavaScript loader, a small data pack, an HTML shell, and a wasm binary that carries the engine runtime. In the build we shipped this week, that binary is 38 MB.",
      "Thirty eight megabytes is not a rounding error, and it is the single number that decides whether the feature is usable on a phone. Here is what the export contains, and the four things that make that weight survivable in production."
    ],
    "sections": [
      {
        "heading": "What the export directory actually contains",
        "paragraphs": [
          "The numbers from our build, measured on disk rather than estimated: index.wasm at 38 MB, index.pck at roughly 6.4 KB because the project holds one scene and one script, index.js at about 274 KB for the loader, plus the HTML shell, an icon, and two small audio worklet files.",
          "That shape is worth understanding. The wasm file is mostly engine, not content. It barely changes when you add a level, which means the same 38 MB is paid by a two minute game and a two hour game. Your content cost lives in the pck."
        ],
        "bullets": [
          "index.wasm carries the runtime and dominates the download.",
          "index.pck holds your scenes, scripts and assets, and is tiny by comparison here.",
          "The loader JavaScript is measured in hundreds of kilobytes, not megabytes."
        ]
      },
      {
        "heading": "Serve it as application/wasm or lose streaming compile",
        "paragraphs": [
          "Browsers will refuse to compile a wasm binary streamed with the wrong content type. Our host returned application/wasm with a content length of 39,514,754 bytes, and that is exactly what you want to see when you check headers on the deployed URL.",
          "This is the first thing to verify after any deploy, because it is invisible in local testing. A misconfigured static host will happily serve the file as application/octet-stream and the game will fail in a way that looks like a bug in your code."
        ],
        "bullets": [
          "Check the response headers, not just the status code.",
          "Content-Type must be application/wasm.",
          "Content-Length should match the file on disk."
        ]
      },
      {
        "heading": "Compression is where 38 MB stops being 38 MB",
        "paragraphs": [
          "Wasm compresses well because it is dense, repetitive bytecode. On the wire with gzip or brotli the transfer is a fraction of the file on disk, and the browser decompresses transparently. This is the difference between a download that feels like a video and one that feels like a large image.",
          "If your CDN does not compress wasm by default, enable it explicitly. Do not gzip the file yourself into index.wasm.gz unless the host is configured to serve it, because a file with a .gz extension handed to a browser as wasm will not work."
        ],
        "bullets": [
          "Turn on brotli or gzip for .wasm at the CDN, not in the repository.",
          "Do not rename the binary to fake compression.",
          "Measure transfer size in the network panel, not the file size on disk."
        ]
      },
      {
        "heading": "Keep the bundle off the critical path",
        "paragraphs": [
          "A 38 MB payload must never load on a page that also has to render marketing content. We serve the game from its own path, so the homepage stays fast and the download only starts when someone opens the game.",
          "Once they do, give the page a real loading state. The engine takes a moment to initialise after the download finishes, and a blank canvas during that gap reads as broken. A simple progress label is enough."
        ],
        "bullets": [
          "Host the build at its own route rather than embedding it in a content page.",
          "Show a loading state that reflects both download and engine start.",
          "Never block first paint on the game bundle."
        ]
      },
      {
        "heading": "Prove the deploy shipped, with a 404 test",
        "paragraphs": [
          "The most useful check we ran had nothing to do with size. Requesting the deployed asset path returned 404 while the local build contained the file, which proved the site had not actually published the new build. A green local build tells you the files exist on your machine, not that they exist on the internet.",
          "The habit that follows is simple. After every publish, request one asset that only exists in the new build. If it 200s with the right content type, the deploy is real. If it 404s, nothing else about the release matters yet."
        ],
        "bullets": [
          "Request the wasm path directly after publishing.",
          "Confirm status 200 and the correct content type together.",
          "Treat a 404 as a failed deploy, not a broken game."
        ]
      },
      {
        "heading": "Cache the binary hard and the HTML lightly",
        "paragraphs": [
          "The wasm binary for a released build will not change, so it can carry a long cache lifetime. The HTML shell and the loader should not, because that is how you point clients at the next build without asking them to clear a cache.",
          "If your deploy reuses the same filenames for the binary, as ours does, cache invalidation is the risk. Either version the directory per release or keep the browser cache modest and let the CDN do the work."
        ],
        "bullets": [
          "Long cache on the binary, short cache on the HTML entry point.",
          "Version the output directory when the build changes.",
          "Test a hard reload path before launch, not after."
        ]
      }
    ],
    "faq": [
      {
        "question": "Is 38 MB too large for a web game?",
        "answer": "It is large for a first load and fine for a deliberate one. The decision is about context: a game someone chose to open can justify the download, while a landing page cannot. Keep it on its own route and compress it on the wire."
      },
      {
        "question": "Why is the pck file so small compared to the wasm?",
        "answer": "The wasm carries the engine itself, which is the same size regardless of your content. The pck holds your scenes, scripts and assets. A nearly empty project still produces a large wasm and a tiny pck."
      },
      {
        "question": "Do I need special headers for a threaded build?",
        "answer": "Yes, a build with thread support needs cross-origin isolation headers, COOP and COEP, or it will refuse to start. Exporting with thread support off avoids that requirement entirely, at some cost to multithreaded performance."
      }
    ]
  },
  {
    "slug": "automating-your-own-browser-safely",
    "title": "Automating your own browser safely, from uploads to MFA",
    "description": "How to drive your own logged-in browser for real tasks: finding the DevTools port, uploading a file past a native dialog, keeping the session, and knowing when to stop and hand over to a human.",
    "date": "November 1, 2026",
    "datePublished": "2026-11-01",
    "readingMinutes": 6,
    "tags": [
      "Automation",
      "Security"
    ],
    "intro": [
      "There is a specific moment in browser automation where everything stalls: a button opens the operating system's file picker. The page is fine, the click worked, and the task cannot continue because a native dialog is beyond the reach of any script running inside the page.",
      "We hit it uploading a profile photo. This is the technique that solved it, along with the boundaries that keep this kind of automation honest when the account belongs to a real person."
    ],
    "sections": [
      {
        "heading": "Why the file dialog defeats page-level automation",
        "paragraphs": [
          "A native file chooser is drawn by the operating system, not the DOM. A script that clicks Upload can open it and then has nothing to click, because the dialog is not a element in the document. Keyboard events go to the window, not to a list of files.",
          "The workaround is to skip the dialog entirely. The DOM already contains a hidden file input, the one the button was about to open, and the browser exposes a way to set its files directly."
        ],
        "bullets": [
          "The visible button usually triggers a hidden input[type=file].",
          "Setting that input directly never opens the native dialog.",
          "The change event still fires, so the site behaves as if a person chose the file."
        ]
      },
      {
        "heading": "Find the debugging port before anything else",
        "paragraphs": [
          "Chrome launched with a debugging port of zero picks a random port and writes it to a file called DevToolsActivePort inside its user data directory. Reading that file is more reliable than assuming 9222, which is often taken or disabled.",
          "Two practical details cost us time. The DevTools HTTP endpoint may require a PUT rather than a GET to open a new tab, and the websocket handshake is rejected unless you suppress the Origin header or allow it explicitly. Both failures look like the browser refusing to talk to you."
        ],
        "bullets": [
          "Read DevToolsActivePort rather than guessing a port number.",
          "Use PUT for the new-tab endpoint.",
          "Suppress the Origin header on the websocket, or Chrome answers 403."
        ]
      },
      {
        "heading": "Set the file, then let the site react on its own",
        "paragraphs": [
          "With a connection open, evaluate the page to grab the file input element, then call the protocol's file-setting method with the element and an absolute path. The page receives a change event and continues into whatever flow it was designed for. No dialog, no coordinates, no guessing.",
          "What happens next belongs to the site. In our case the upload turned into an image cropper with its own save button, which we clicked once and then verified from a separate angle rather than trusting the click."
        ],
        "bullets": [
          "Resolve the input by selector, not by position on the page.",
          "Pass an absolute path to the file.",
          "Screenshot or read the DOM afterwards to confirm the result."
        ]
      },
      {
        "heading": "Reuse the session instead of starting a new browser",
        "paragraphs": [
          "The value of automating your own browser is that it is already logged in. Starting a fresh profile throws away every cookie and forces a login you may not be able to complete, so reuse the existing session and leave its state intact.",
          "That also means respecting whatever the person is doing in that window. Refreshing repeatedly, clearing cookies to get past an obstacle, or opening a second browser are all ways to lose the session and, often, to trigger a security prompt you cannot answer."
        ],
        "bullets": [
          "Keep cookies and the existing profile.",
          "Do not clear site data to escape a challenge.",
          "Avoid loops of refreshes on a page that is already loading."
        ]
      },
      {
        "heading": "Passwords, MFA and captchas belong to the human",
        "paragraphs": [
          "There is a line between automating a task and impersonating an account holder. Passwords, one-time codes, device approvals and bot challenges are on the far side of it. When Google asks for a tap on a phone, the correct action is to ask the owner to approve it, then continue once they have.",
          "This is not only about rules. It is about correctness. A code typed on the owner's behalf can lock an account, and a challenge solved by guessing produces a session that looks compromised."
        ],
        "bullets": [
          "Ask the owner to approve the prompt on their own device.",
          "Never request a password or a one-time code in a chat message.",
          "Let a bot challenge be solved in the same browser by a person."
        ]
      },
      {
        "heading": "Verify the end state, not the click",
        "paragraphs": [
          "A successful click proves nothing. The proof is in the state afterwards: the image on the page, the row in the table, the message in the thread, the asset returning 200 at its public URL.",
          "We treat every scripted action the same way. Act, wait for the system to respond, then read the result through an independent channel. When the two disagree, the action is not done no matter how clean the click log looks."
        ],
        "bullets": [
          "Read the resulting state from the page or the API.",
          "Compare against the expected end state explicitly.",
          "If verification is impossible, say so instead of implying success."
        ]
      }
    ],
    "faq": [
      {
        "question": "Is it safe to leave remote debugging enabled?",
        "answer": "Only on a machine you control and only while you need it. The debugging port gives full control of the browser session, including cookies. Bind it to localhost, and close the browser or restart without the flag when you have finished."
      },
      {
        "question": "Can this upload files to any site?",
        "answer": "Mechanically yes, which is why the account matters. Use it on accounts you own or are authorised to operate, and treat anything that changes another person's account as a decision to take with them rather than for them."
      },
      {
        "question": "What if the page uses a drag-and-drop uploader with no file input?",
        "answer": "Most drag-and-drop implementations still include a hidden input as a fallback for accessibility and for the file picker. If there genuinely is none, dispatch the drop event through the protocol with a file payload, but expect to fall back to a human hand for stubborn cases."
      }
    ]
  }
];

// ISO calendar dates sort chronologically without a locale or timezone.
export const BLOG_LAST_UPDATED = BLOG_POSTS.map((post) => post.dateModified ?? post.datePublished)
  .sort()
  .at(-1);

export function getPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p?.slug === slug);
}


/** House editorial floor only. Google does not prescribe a minimum word count. */
export const MIN_INDEXABLE_WORDS = 800;

export function postWordCount(post: BlogPost): number {
  const text = [
    ...post.intro,
    ...post.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.bullets ?? [])]),
    ...post.faq.flatMap((f) => [f.question, f.answer]),
  ].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}

/** Thin articles stay readable by link but are hidden from search, the sitemap, the blog list and ads. */
export function isIndexablePost(post: BlogPost): boolean {
  return postWordCount(post) >= MIN_INDEXABLE_WORDS;
}

export const INDEXABLE_BLOG_POSTS = BLOG_POSTS.filter(isIndexablePost);

export function getAdjacent(slug: string): { prev?: BlogPost; next?: BlogPost } {
  const i = INDEXABLE_BLOG_POSTS.findIndex((p) => p?.slug === slug);
  if (i < 0) return {};
  return {
    prev: i > 0 ? INDEXABLE_BLOG_POSTS[i - 1] : undefined,
    next: i < INDEXABLE_BLOG_POSTS.length - 1 ? INDEXABLE_BLOG_POSTS[i + 1] : undefined,
  };
}

/** True for non-blog links, and for blog links whose article is indexable. */
export function isIndexableBlogPath(path: string): boolean {
  const m = /^\/blog\/([^/?#]+)/.exec(path);
  if (!m?.[1]) return true;
  const post = getPost(m[1]);
  return !!post && isIndexablePost(post);
}
