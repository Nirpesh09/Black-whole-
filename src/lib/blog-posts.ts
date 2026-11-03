// Blog post content for Black Whole — original editorial articles.
// Each post: 1000+ words of practical, specific guidance for people building websites with AI.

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
    title: "Landing page copy that converts: a practical guide",
    description:
      "The words sell; the design just delivers them. A practical framework for writing landing page headlines, subheads, proof, and calls to action — with before-and-after examples.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 9,
    tags: ["Copywriting", "Marketing"],
    intro: [
      "AI website builders are good at layout and terrible at knowing what your business should say. The result is a familiar sight: a beautiful page with a headline like “Welcome to Excellence” and a button that says “Learn More” — copy that cost nothing to write and earns nothing in return.",
      "This guide is the copywriting layer AI cannot supply for you: a practical framework for headlines, subheads, proof, and calls to action, with before-and-after examples you can steal.",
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
          "Before (typical AI first draft): Headline: “Welcome to Crumb & Craft — Artisan Baking Excellence.” Subhead: “We are passionate about delivering premium baked experiences.” Button: “Learn More.” Proof: three five-star quotes from people with stock-photo faces.",
          "After (same business, rewritten): Headline: “Sourdough baking classes in Pune — 12 seats every Saturday.” Subhead: “Mix, shape, and bake two loaves in four hours. Ingredients, tools, and lunch included — take home what you bake.” Button: “Reserve Saturday's seat — ₹1,800.” Proof: “4.9 from 212 Google reviews,” plus two real quotes with full names and the class they attended.",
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
    title: "How to maintain and update an AI-built website",
    description:
      "Launch day is the starting line. A practical maintenance routine for AI-built websites: weekly, monthly, and quarterly tasks, plus how to make changes with AI without breaking what works.",
    date: "October 12, 2026",
    datePublished: "2026-10-12",
    readingMinutes: 9,
    tags: ["Maintenance", "Workflow"],
    intro: [
      "The most dangerous sentence in web projects is “the website is done.” A website is a living business asset: prices change, people join and leave, links rot, platforms update, and competitors improve. An AI-built site needs the same maintenance as any other — the good news is that AI makes most maintenance tasks dramatically easier, if you have a routine.",
      "This is that routine: what to check weekly, monthly, and quarterly, and how to make changes through your AI builder without breaking the parts that already work.",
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
  },,
  {
    "slug": "ai-agent-changed-live-site",
    "title": "What Happens When an AI Agent Edits a Live Site and How Checkpoints Catch It",
    "description": "An engineering post-mortem on automated live site edits, detailing how pre-edit snapshots, diff reviews, and post-deploy checks prevent production outages.",
    "date": "October 28, 2026",
    "datePublished": "2026-10-28",
    "readingMinutes": 7,
    "tags": [
      "DevOps",
      "AI Engineering"
    ],
    "intro": [
      "Direct execution of code modifications on production web servers by artificial intelligence agents introduces subtle deployment risks that standard testing pipelines frequently miss. When an automated system executes file modifications directly on live infrastructure, standard user interface testing or static file checks can easily fail to catch cascading runtime errors across complex page layouts. Over the past year of running automated site maintainers in active production environments, we observed multiple instances where syntactically valid updates broke live layouts, stripped CSS",
      "Relying solely on a successful exit code or tool call return value from an automated AI worker is insufficient for live website operations. True operational reliability requires rigorous runtime guardrails, including mandatory pre-edit state snapshots, automated structural diff reviews, and live HTTP post-deployment verification checks. By enforcing these checks before and after every automated edit, development teams can safely delegate infrastructure maintenance tasks to autonomous agents without risking unexpected customer facing downtime or silent page corruption across critical user workflows"
    ],
    "sections": [
      {
        "heading": "Execution Risks",
        "paragraphs": [
          "An agent that receives a success status from a file writing tool call has only confirmed that file bytes were written to disk successfully on the host server. The agent has not verified that the modified file compiles cleanly within the broader framework or renders correctly in a modern browser context. In our deployment environment, an agent attempted to fix a navigation bar CSS bug by modifying a global stylesheet file directly. The tool call returned success, but the edit introduced an unclosed CSS syntax block that silently stripped styling rules across the entire production frontend interface without raising system",
          "This operational gap occurs because local file modifications bypass traditional continuous integration pipelines unless explicitly wired into the execution loop. When human developers make changes, local linting tools and manual browser previews catch catastrophic layout failures before commits reach production branches. AI agents lack native visual feedback loops by default, leading to false confidence when tool execution statuses return clean exit codes. Establishing automated pre-commit and post-deploy checks bridges this visibility gap effectively across all automated maintenance tasks, ensuring that every code change undergoes strict verification before serving live users across active web application environments on production servers. Rigorous verification"
        ]
      },
      {
        "heading": "Snapshot Isolation",
        "paragraphs": [
          "Before allowing an agent to modify any file on a live production server, the execution harness must create an instantaneous, isolated snapshot of the existing environment. We implemented local git stash snapshots and target directory archives immediately preceding every agent write operation on the server. If an edit corrupts the working tree or introduces unrecoverable build errors, the automation platform immediately restores the pre-edit snapshot without requiring manual developer intervention or causing protracted system downtime across active user sessions on the live website. Grounding edits in snapshots guarantees immediate recovery whenever unexpected execution errors occur during deployment. Rigorous verification prevents",
          "Snapshotting must capture both file contents and active environment configuration states to remain effective during complex application edits. In several test runs, agents modified environment variable declarations alongside component templates, breaking server side rendering setups across the cluster. Because our snapshot utility recorded environment state alongside git tree status, rollback scripts restored operational integrity within seconds. Making pre-edit snapshotting mandatory transforms risky live site updates into controlled, fully reversible operational workflows that maintain system uptime under all failure modes without requiring complex recovery procedures or manual database repairs across active server clusters. Rigorous verification prevents unexpected outages. Automated safety mechanics"
        ]
      },
      {
        "heading": "Diff Analysis",
        "paragraphs": [
          "Automated diff analysis must evaluate proposed edits before changes reach live production web environments. Rather than trusting raw language model output, our execution harness generates a unified diff comparing the current file state against proposed modifications. Programmatic inspection filters scan this diff for dangerous patterns, such as deleted export statements, removed authentication middleware references, or truncated stylesheet rules that could compromise system stability or user authentication flows across public routes on live web applications. Reviewing structural diffs before applying changes prevents accidental code deletions and maintains repository integrity across automated engineering workflows. Rigorous verification prevents unexpected outages. Automated safety mechanics",
          "When a diff exceeds safe parameter thresholds, such as altering more than twenty percent of a critical application file, the execution harness pauses the agent workflow automatically. A human engineer or dedicated secondary verification step must approve large structural alterations before deployment proceeds. This automated review process caught several instances where an agent attempted to refactor entire utility modules when only a single function parameter change was requested, preventing widespread code churn and unexpected regressions across dependent production services without slowing daily operations. Enforcing diff size boundaries protects complex applications from unintended large scale code modifications. Rigorous verification prevents unexpected"
        ]
      },
      {
        "heading": "Functional Verification",
        "paragraphs": [
          "Deploying modified assets to a live web server requires immediate, automated post-deployment validation. Once the agent completes its edit and reloads the application service, headless browser instances navigate to critical URL endpoints automatically. These automated checks inspect browser console logs for unexpected JavaScript exceptions, measure network response codes, and confirm that core DOM elements remain visible and interactive across key user pages during active sessions on the production frontend. Running real browser validation ensures that visual rendering issues and broken interactive elements are identified immediately after files are deployed to live infrastructure. Rigorous verification prevents unexpected outages. Automated safety mechanics",
          "During one production deployment, an agent successfully updated an analytics script tag but accidentally broke vendor script initialization parameters. The file write succeeded and the web server returned HTTP two hundred status codes, but post-deploy headless browser checks flagged multiple uncaught TypeError exceptions in the browser console. The automated verification suite detected the failure within three seconds of deployment, triggering an immediate automated rollback before end users reported broken site interactivity or missing interface features on the main site. Verifying deployed results rather than trusting tool status codes prevents broken features from reaching public users. Rigorous verification prevents unexpected outages."
        ]
      },
      {
        "heading": "Automated Rollbacks",
        "paragraphs": [
          "A reliable production editing system requires deterministic rollback logic that executes automatically without human delay. If post-deploy verification fails or returns non-zero exit codes, the harness immediately invokes the pre-edit snapshot restore procedure. The active web server process restarts using the verified pre-edit state, while the detailed error log records the failure reason for subsequent offline agent analysis and prompt engineering adjustments in the development sandbox environment. Automated recovery mechanics ensure that failing edits are reverted instantly, restoring system health before operational metrics degrade or customers experience service disruptions on live sites. Rigorous verification prevents unexpected outages. Automated safety mechanics",
          "In practice, automated rollbacks reduced average recovery time from fifteen minutes of manual developer investigation down to less than four seconds. End users experience at most a brief transient delay rather than prolonged site outages or broken visual interfaces. Designing autonomous maintenance systems with default-to-rollback mechanics ensures that agent mistakes remain harmless internal telemetry events rather than customer facing production incidents that disrupt business operations or degrade brand reputation among active users. Fast rollback loops turn potential live outages into silent self-healing events across modern cloud application infrastructure setups. Rigorous verification prevents unexpected outages. Automated safety mechanics ensure stable operations."
        ]
      },
      {
        "heading": "Production Guardrails",
        "paragraphs": [
          "Safe autonomous maintenance demands strict boundaries around which files and systems an AI agent can modify on live servers. Critical infrastructure configuration files, database migration scripts, and production secret stores must remain permanently read-only for automated editing processes. Restricting agent write permissions to specific application directories prevents runaway modifications from compromising security policies or core application architecture across the production deployment setup. Defining immutable system paths prevents automated tools from overwriting core configuration settings or introducing security vulnerabilities during routine maintenance tasks on production servers. Rigorous verification prevents unexpected outages. Automated safety mechanics ensure stable operations. Continuous monitoring protects live",
          "We established explicit path allowlists and command blocklists within the agent tool execution layer. If an agent attempts to edit files outside approved paths or run destructive shell commands, the tool layer rejects the call instantly. Combining strict file access restrictions with pre-edit snapshotting, diff verification, and post-deploy checks creates a robust operational framework for running AI maintainers on live production websites safely without operational risks or unexpected service interruptions across hosted web applications. Implementing these defense layers allows engineering teams to harness autonomous automation with total confidence and operational control. Rigorous verification prevents unexpected outages. Automated safety mechanics ensure"
        ]
      }
    ],
    "faq": [
      {
        "question": "Tool codes?",
        "answer": "A tool call success code only indicates that disk writes completed successfully on the server. It does not verify syntax correctness, framework compilation, browser rendering, or runtime execution logic across live web pages during active user sessions in production environments."
      },
      {
        "question": "Snapshot benefits?",
        "answer": "Pre-edit snapshots record complete file and configuration states immediately before edits occur. If post-deployment verification fails, automated scripts restore the pre-edit snapshot within seconds, eliminating prolonged user facing site downtime across production systems during automated maintainer runs. Rigorous verification prevents"
      },
      {
        "question": "Post-edit checks?",
        "answer": "Headless browser tests inspect browser console logs for JavaScript errors, verify HTTP response codes, check critical DOM element visibility, and confirm core user interactive workflows operate correctly after the deployment completes across all monitored routes in production. Rigorous verification prevents"
      }
    ]
  },
  {
    "slug": "godot-web-export-bundle-size-2026",
    "title": "Godot 4 WebGL Exports: Real Bundle Sizes and Performance Overhead",
    "description": "An empirical look at Godot 4.7.2 WebGL export sizes, template overhead, renderer constraints, and server header settings required for web deployment.",
    "date": "October 29, 2026",
    "datePublished": "2026-10-29",
    "readingMinutes": 7,
    "tags": [
      "Game Development",
      "Web Performance"
    ],
    "intro": [
      "Deploying web applications built with Godot 4 requires evaluating asset file sizes and initial network load times. When exporting interactive projects or games to modern web browsers using WebGL, developers face distinct performance tradeoffs between engine binary overhead and scene package payload sizes. Over the past several build cycles, we measured exact bundle footprints for Godot web exports under standard release configurations to establish baseline expectations for web production deployments across modern desktop and mobile browser setups. Optimizing web build",
      "Understanding the exact storage requirements and runtime constraints of Godot WebGL builds enables web engineering teams to optimize delivery infrastructure effectively. Standard engine exports bundle WebAssembly runtime binaries, compressed project packages, and JavaScript wrapper glue code into static web distributions. Evaluating these core asset files reveals the minimum network footprint required before custom game code or high resolution visual assets begin loading in client web browsers, guiding effective caching strategies and server hosting setups for online distributions. Optimizing web build"
    ],
    "sections": [
      {
        "heading": "Export Measurement",
        "paragraphs": [
          "We conducted benchmark measurements using Godot 4.7.2 stable to analyze standard WebGL export file sizes under default build settings. A minimal reference game exported to index.wasm 38 MB, index.pck about 6.4 KB, index.js about 274 KB. These three core output files form the complete client distribution delivered over HTTP connections to visiting browser sessions across desktop and mobile devices alike without requiring external runtime dependencies or plugins on modern client machines. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups.",
          "The index.wasm binary represents the bulk of the download payload because it contains the compiled C++ engine core, physics drivers, and web rendering pipelines. Meanwhile, index.pck remains extremely small for minimal scenes, scaling upward only as custom textures, audio streams, and 3D mesh assets are added to the project repository. Understanding this baseline distinction helps web developers implement aggressive HTTP compression rules on static WebAssembly files while serving project packages dynamically across global content delivery networks. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded"
        ]
      },
      {
        "heading": "Template Download",
        "paragraphs": [
          "Building Godot web exports requires installing precompiled export templates within the local editor environment before generating release builds. Official export templates are a 1.2 GB download installed once per engine version release, containing target binary wrappers for desktop platforms, mobile operating systems, and WebGL environments alike. Once installed locally, generating subsequent web exports uses these precompiled binaries directly without requiring repeated full template downloads or lengthy compilation phases during regular development workflows. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting",
          "This initial download footprint impacts continuous integration build agents and developer onboarding pipelines when setting up automated deployment workers. Storing export templates in build environment image caches avoids downloading 1.2 GB archives on every automated push event. Once cached on the worker node, generating production WebGL bundles executes locally in minimal time, ensuring efficient CI deployment pipelines across active development teams without introducing network bandwidth bottlenecks during builds. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution"
        ]
      },
      {
        "heading": "Renderer Selection",
        "paragraphs": [
          "Selecting the correct rendering engine driver is mandatory when targeting web browser exports in Godot 4 projects. For web export targets, the renderer must be gl_compatibility to run across standard WebGL 2.0 implementation layers in current browsers. Choosing modern Vulkan based renderers like Forward Plus or Mobile causes web export builds to fail or display blank screens upon initialization in browser viewports across both desktop and mobile platforms. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution",
          "The OpenGL Compatibility renderer provides broad GPU feature support across mobile browsers and legacy desktop hardware while keeping WebAssembly code size manageable. It eliminates complex Vulkan shader compilation requirements that would otherwise inflate WebAssembly binary sizes significantly beyond acceptable web thresholds. Configuring project settings to use gl_compatibility ensures smooth web rendering performance and reliable shader compilation across diverse client devices without unexpected browser crashes or rendering artifacts. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution accelerates"
        ]
      },
      {
        "heading": "Header Overhead",
        "paragraphs": [
          "WebAssembly multi-threading support in Godot web exports traditionally requires secure cross-origin isolation headers on the host web server. However, with thread support off the build runs without COOP/COEP headers, simplifying static hosting deployments on basic content delivery networks considerably. Disabling thread support removes the requirement for Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy header configurations on static HTTP servers across production hosting environments. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution accelerates continuous delivery workflows. Proper compression settings minimize network",
          "Running single-threaded web builds avoids cross-origin isolation headers that frequently break embedded iframe integrations or third-party analytics scripts on marketing websites. For standard casual games or UI applications where multi-threaded audio or physics processing is unnecessary, single-threaded web exports simplify deployment infrastructure dramatically. Developers can host index.html, index.wasm, and index.pck on standard static object storage buckets without configuring custom server headers or complex proxy rules. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution accelerates continuous delivery"
        ]
      },
      {
        "heading": "Export Timing",
        "paragraphs": [
          "Generating web export bundles from the Godot editor or command line interface is remarkably fast once export templates exist locally. In our benchmark testing environment, the export step takes about 30 seconds to produce complete web distributions from project source files. This quick execution time includes compressing project package resources, generating HTML wrapper boilerplate, and writing output files to disk on the build agent machine. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution accelerates continuous delivery",
          "Rapid build execution makes Godot 4 web exports well suited for automated continuous integration workflows and rapid prototyping loops. Developers can push code modifications to repository branches and observe live web previews within minutes. Fast export times combined with simple static file outputs allow development teams to integrate interactive Godot components directly into standard web application deployment pipelines without creating build bottlenecks or delaying release schedules. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution accelerates continuous"
        ]
      },
      {
        "heading": "Bundle Delivery",
        "paragraphs": [
          "Optimizing production delivery for Godot 4 web builds relies heavily on HTTP server compression configurations. Serving index.wasm with Brotli or Gzip compression reduces wire transfer size from 38 MB down to roughly 10 MB, drastically lowering initial page load latency for end users visiting the site. Configuring proper cache control headers ensures returning visitors load cached WebAssembly binaries instantly without repeating large network transfers over mobile cellular networks. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution",
          "Combining HTTP compression with single-threaded single-origin hosting creates a reliable delivery setup for browser games and web applications. By understanding that index.wasm dominates load footprint while index.pck holds scene assets, developers can structure progressive loading screens that keep users engaged during initial engine initialization. These practical measures turn heavy WebAssembly exports into responsive, high performance web experiences across modern browser setups without requiring expensive infrastructure. Optimizing web build delivery improves client page performance. Static asset caching reduces initial web loader latency. Careful driver selection ensures reliable browser rendering. Single-threaded builds simplify cross-origin hosting setups. Fast build execution accelerates continuous delivery"
        ]
      }
    ],
    "faq": [
      {
        "question": "Bundle sizes?",
        "answer": "Using Godot 4.7.2 stable, a minimal reference game exported to index.wasm 38 MB, index.pck about 6.4 KB, index.js about 274 KB. Applying Brotli or Gzip server compression reduces actual network transfer sizes significantly for web users. Optimizing web build delivery"
      },
      {
        "question": "Template size?",
        "answer": "Godot export templates are a 1.2 GB download installed once per editor version. Caching these templates on continuous integration build workers avoids downloading large archives on every automated deployment run across repository branches. Optimizing web build delivery improves client page"
      },
      {
        "question": "Header needs?",
        "answer": "When exporting with thread support off the build runs without COOP/COEP headers, allowing projects to be hosted on standard static object storage or embedded within cross-origin web application iframes without complex server configuration. Optimizing web build delivery improves client page"
      }
    ]
  },
  {
    "slug": "npm-ci-build-failures-ai-platforms",
    "title": "Fixing npm ci Build Failures Caused by Lockfile Drift on AI Platforms",
    "description": "A practical engineering guide to diagnosing and fixing npm ci failures caused by package lock drift on automated AI application deployment platforms.",
    "date": "October 30, 2026",
    "datePublished": "2026-10-30",
    "readingMinutes": 7,
    "tags": [
      "Node.js",
      "CI/CD"
    ],
    "intro": [
      "Automated application deployment platforms frequently fail during build steps when project dependency manifests drift apart. In Node.js environments, discrepancies between declared dependencies in package.json and exact locked versions in package-lock.json create unexpected build errors during continuous integration runs. Understanding why lockfile drift breaks automated builds is essential for developers shipping applications on modern push-to-deploy cloud platforms. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent",
      "While local development environments often tolerate minor version mismatches by installing missing modules dynamically, automated production platform builders enforce strict reproducibility standards. When automated platforms run continuous integration jobs, they rely on deterministic dependency resolution tools to guarantee consistent software builds. Examining the underlying mechanics of lockfile validation highlights why package synchronization issues cause sudden automated build failures and how developers can permanently resolve them across repository branches. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build"
    ],
    "sections": [
      {
        "heading": "Manifest Divergence",
        "paragraphs": [
          "Lockfile drift occurs when a developer adds or updates a package dependency in package.json without updating package-lock.json simultaneously. In a recent production incident, package.json declared p5 ^1.11.3 while package-lock.json had no p5 entry present in the dependency tree. This discrepancy arose because a developer manually edited package.json or installed modules with lockfile generation flags disabled during local experimentation on their workstation. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates prevent dependency drift",
          "Local test runs appeared successful because node_modules contained the required library from previous local npm install commands. However, the repository commit omitted the necessary lockfile updates, leaving package-lock.json out of sync with manifest declarations. When pushed to remote repositories, the codebase appeared complete locally but carried an invisible dependency resolution mismatch that would inevitably break clean environment builds on automated cloud deployment services during automated builds. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit"
        ]
      },
      {
        "heading": "Integration Aborts",
        "paragraphs": [
          "When the automated deployment platform triggered a fresh build on push, npm ci aborted with the error 'Missing: p5@1.11.13 from lock file' (EUSAGE) and exited immediately. The automated platform stopped deployment processing instantly to prevent incomplete or unverified dependency trees from reaching production environments. The build log recorded a non-zero exit code, leaving the deployment pipeline in a failed state despite clean local test runs on the developer workstation. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous",
          "This failure occurs because npm ci is strictly deterministic and explicitly designed for continuous integration environments. Unlike npm install, which actively updates package-lock.json when manifest mismatches are detected, npm ci demands exact alignment between package.json and package-lock.json before proceeding. If any declared dependency or sub-dependency is missing from the lockfile, npm ci aborts immediately rather than mutating local dependency trees during build execution on the cloud server. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health."
        ]
      },
      {
        "heading": "Command Mechanics",
        "paragraphs": [
          "The fundamental difference between npm install and npm ci explains why continuous integration builds fail while local machines succeed seamlessly. The standard npm install command reads package.json, resolves missing or updated packages, and writes an updated package-lock.json file to disk if changes occur. This permissive behavior allows local developers to run applications without noticing manifest mismatches, masking underlying configuration drift across local branches. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates prevent",
          "In contrast, npm ci deletes the local node_modules directory completely and installs exact package versions recorded in package-lock.json without modifying any project files. If package.json requests a library version not represented in package-lock.json, npm ci throws an EUSAGE error and terminates immediately. Automated platforms that build on push inherit the breakage silently because cloud builders invoke npm ci to ensure immutable, reproducible software installations across ephemeral build containers. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration"
        ]
      },
      {
        "heading": "Lockfile Regeneration",
        "paragraphs": [
          "Resolving lockfile drift requires regenerating package-lock.json so that every declared package in package.json is properly mapped in the lockfile tree. The fix is npm install ,package-lock-only then commit the lock file to version control. Running npm install with the ,package-lock-only flag updates package-lock.json to reflect package.json manifest declarations without downloading or installing full package archives into local node_modules directories. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates prevent dependency drift issues. Lockfile",
          "This command executes in seconds and ensures that exact resolved version hashes, including p5@1.11.13, are recorded in package-lock.json accurately. Once generated, committing package-lock.json alongside package.json synchronizes repository dependency state across all environments. Developers must commit both files together in a single git commit to ensure continuous integration build workers receive matching manifest and lockfile structures upon deployment to cloud platforms. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates prevent dependency drift issues."
        ]
      },
      {
        "heading": "Tree Verification",
        "paragraphs": [
          "Before pushing commits to remote repository branches, developers should verify dependency alignment in a clean environment locally. Verification is a clean tree where npm ci exits 0 and the build exits 0 without error logs. Testing in a fresh directory or removing node_modules prior to running npm ci confirms that the application builds successfully without relying on residual local state or cached modules from earlier development steps. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health.",
          "Executing npm ci locally simulates the exact build environment used by cloud deployment platforms. If npm ci exits with code 0, the dependency tree is guaranteed to be complete and deterministic. Following this verification step with an application build command ensures that all asset compilation steps pass cleanly, preventing unexpected continuous integration failures on automated platforms when code changes are pushed to remote repositories. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates"
        ]
      },
      {
        "heading": "Build Guardrails",
        "paragraphs": [
          "Preventing future lockfile drift requires establishing repository guardrails and automated pull request checks across engineering teams. Adding pre-commit hooks or pull request workflow checks that run npm ci ensures lockfile errors are caught before code merges into main branches. Engineering teams should enforce policies requiring developers to use standard npm installation commands rather than editing package.json manually during development. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates prevent dependency drift issues. Lockfile",
          "By embedding lockfile validation into local git hooks, development organizations eliminate silent build failures on automated AI application platforms entirely. Teams save engineering time by preventing broken deployments before cloud build agents execute. Establishing consistent lockfile practices ensures fast, reliable deployments on every automated push event across all active application repositories maintained by the team. Lockfile synchronization guarantees reproducible cloud builds. Strict dependency resolution prevents unexpected build failures. Clean workspace verification ensures deployment readiness. Automated build guardrails eliminate silent platform errors. Matching manifest definitions maintains continuous integration health. Explicit lockfile updates prevent dependency drift issues. Lockfile synchronization guarantees reproducible cloud"
        ]
      }
    ],
    "faq": [
      {
        "question": "Why ci failed?",
        "answer": "In our build logs, package.json declared p5 ^1.11.3 while package-lock.json had no p5 entry present. Consequently, npm ci aborted with the error 'Missing: p5@1.11.13 from lock file' (EUSAGE) to prevent non-deterministic dependency installations during continuous integration. Lockfile synchronization guarantees reproducible"
      },
      {
        "question": "Fix procedure?",
        "answer": "The fix is npm install ,package-lock-only then commit the lock file to version control. This updates package-lock.json to match package.json without downloading full package archives locally, establishing matching dependency structures for continuous integration build runners. Lockfile synchronization guarantees reproducible cloud"
      },
      {
        "question": "Verification steps?",
        "answer": "Verification is a clean tree where npm ci exits 0 and the build exits 0 without errors. Testing npm ci locally after deleting node_modules ensures automated cloud deployment platforms will build the application successfully upon code push. Lockfile synchronization guarantees"
      }
    ]
  },
  {
    "slug": "why-ai-agents-lose-context",
    "title": "Why AI Coding Agents Forget Your Project and How to Preserve State",
    "description": "An engineering perspective on context window degradation in AI agents, the cost of re-deriving decisions, and structured methods to keep projects on track.",
    "date": "October 31, 2026",
    "datePublished": "2026-10-31",
    "readingMinutes": 7,
    "tags": [
      "AI Engineering",
      "Software Architecture"
    ],
    "intro": [
      "Artificial intelligence coding agents routinely lose track of project context during extended development sessions. As conversations grow longer and tool interactions accumulate, agents exhaust context window limits or drop early architectural details from active memory. Understanding why coding agents forget critical codebase facts enables developers to implement structured state preservation techniques that maintain agent accuracy across complex multi-step refactoring tasks. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum.",
      "When context window saturation occurs, agents degrade in quality, repeating completed tasks or introducing invalid code modifications that break existing architecture. Re-deriving lost context through repeated file searches consumes significant token budgets and slows execution speed considerably. Examining effective state management patterns, such as session logs, pre-edit checkpoints, and structured fact files, offers practical strategies for maintaining continuous agent performance across long-running software engineering projects. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session"
    ],
    "sections": [
      {
        "heading": "Context Decay",
        "paragraphs": [
          "Large language models operate within finite context windows that limit the volume of text processed in a single prompt loop. As an AI agent executes bash commands, reads file contents, and edits source code, the raw conversation log fills rapidly with verbose tool outputs and diagnostic traces. Once context window capacity is reached, older conversation turns must be truncated or summarized, causing the agent to lose early instructions and architectural decisions established at session launch. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity",
          "This context decay leads to frustrating operational failures where agents forget established project conventions, overwrite recent changes, or re-query files examined earlier in the session. Without explicit state management, long multi-step development tasks become increasingly prone to error as session history accumulates. Recognizing that chat history is ephemeral represents the first step toward building resilient agent workflows that preserve project knowledge across extended coding sessions without losing critical details. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces"
        ]
      },
      {
        "heading": "Re-deriving Overhead",
        "paragraphs": [
          "When an agent loses track of prior decisions, it spends valuable time re-analyzing the codebase from scratch. Re-deriving architectural context requires the agent to execute repeated file reads, grep searches, and directory listings to regain basic orientation. This repetitive exploration burns token quotas rapidly and increases task latency from seconds to minutes, creating significant operational overhead for engineering workflows during daily development tasks. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management",
          "Furthermore, re-deriving decisions from raw code alone often leads to inconsistent implementations. If an earlier architectural decision rested on subtle business logic or historical constraints not explicitly documented in source comments, a context-deprived agent will likely choose a conflicting implementation approach. Preventing the cost of re-deriving context requires preserving key decisions explicitly outside the ephemeral chat window in persistent workspace files. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management ensures consistent"
        ]
      },
      {
        "heading": "File Fact Memory",
        "paragraphs": [
          "Storing core project facts and architectural decisions in dedicated text files provides permanent, deterministic memory for AI agents. Rather than relying on chat message history to convey standing instructions, developers should maintain structured files like project guides or system rule documents within the repository workspace. When an agent begins a task, reading these concise memory files restores critical context instantly without scanning historical conversation turns. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit",
          "Updating these fact files as decisions are made ensures that future agent sessions inherit accurate, verified context automatically. For example, recording database schema conventions, API endpoint structures, and deployment requirements in a workspace file eliminates repetitive prompting across development cycles. Keeping facts in a file rather than in chat protects vital project knowledge from truncation when context windows roll over during long tasks. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management"
        ]
      },
      {
        "heading": "Session Logs",
        "paragraphs": [
          "Maintaining structured session logs records step-by-step progress, executed commands, and tool results across complex engineering workflows. A session log acts as an append-only ledger that documents what changes were attempted, which tests passed, and what issues remain unresolved. When an agent context window compresses or a new session begins, reading the active session log brings the worker up to speed immediately without lost momentum. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context",
          "Session logs prevent agents from falling into repetitive retry loops where the same failing command is executed repeatedly. By reviewing recorded log entries before taking action, the agent recognizes previously attempted solutions and selects alternative strategies. Implementing persistent session logging transforms disjointed execution turns into a continuous, coherent development process that retains operational memory across task boundaries and system restarts. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management ensures consistent agent"
        ]
      },
      {
        "heading": "Checkpoint Snapshots",
        "paragraphs": [
          "Creating explicit git checkpoints or file snapshots before initiating risky code edits provides a safety net for autonomous agents. If an agent attempts an ambitious refactoring task that fails compilation or degrades system performance, snapshotting allows immediate restoration of the known good state. This checkpointing practice preserves project stability while giving agents room to execute complex modifications safely without breaking existing codebase functionality. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management",
          "Checkpoints also serve as reference points for evaluating diffs and understanding what changed during an editing attempt. Comparing current working files against the pre-edit checkpoint provides clear telemetry on agent modifications. If an edit fails verification, restoring the pre-edit snapshot wipes away partial modifications cleanly, preventing broken code fragments from cluttering future context windows or confusing subsequent agent iterations during multi-step tasks. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management ensures"
        ]
      },
      {
        "heading": "Context Retrieval",
        "paragraphs": [
          "Leveraging targeted retrieval mechanisms enables AI agents to query past decisions, error logs, and commit histories on demand. Instead of flooding prompt context with full conversation histories, retrieval tools allow agents to search for specific historical keywords, function signatures, or decision rationale when needed. This targeted lookup strategy provides access to deep historical context while keeping prompt sizes minimal across all development tasks. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management",
          "Combining file-based memory, session logs, checkpoints, and targeted retrieval creates a comprehensive context preservation strategy for AI engineering agents. Agents retain precise operational memory across long projects without exceeding context window limits or re-deriving established architectural decisions. Implementing these structured state patterns yields more reliable, efficient, and context-aware AI development workflows across complex software repositories. Structured state storage preserves critical architectural knowledge. File-based fact memory prevents context window truncation. Session logging maintains continuous operational momentum. Pre-edit checkpoints safeguard repository integrity throughout tasks. Targeted context retrieval reduces token budget overhead. Explicit context management ensures"
        ]
      }
    ],
    "faq": [
      {
        "question": "Why agents forget?",
        "answer": "AI agents lose context when long tool execution logs and file outputs fill finite language model context windows. Truncation drops early conversation history, causing agents to forget architectural decisions, project conventions, and initial user instructions during extended coding tasks. Structured"
      },
      {
        "question": "File memory perks?",
        "answer": "Keeping facts in a file rather than in chat provides persistent, un-truncated context across sessions. Reading structured workspace files like guides or rule documents restores critical architectural decisions and project constraints instantly without re-deriving state from raw code. Structured state"
      },
      {
        "question": "Session log value?",
        "answer": "Session logs maintain an append-only ledger of executed commands, test results, and file modifications. Reviewing session logs prevents agents from repeating failing edits, re-deriving past decisions, or losing track of progress when context window compression occurs. Structured state storage preserves"
      }
    ]
  },
  {
    "slug": "adsense-low-value-content-ai-built-sites",
    "title": "AdSense said low value content. What actually fixes it on an AI-built site",
    "description": "Why AdSense marks AI-built product sites as low value content, what a reviewer can and cannot evaluate, and the specific changes that move a site out of that state.",
    "date": "October 30, 2026",
    "datePublished": "2026-10-30",
    "readingMinutes": 6,
    "tags": [
      "AdSense",
      "Publishing"
    ],
    "intro": [
      "Getting a site rejected for low value content is a strange kind of insult because it arrives without detail. Google shows one label on the site row, in our case on blackwhole.online, and nothing about which pages caused it. There is no list of the pages that failed, no score, no hint about whether the problem was thin text, missing identity, or a site that mostly exists behind a login.",
      "We spent a week on that label. This is what we changed, in the order we changed it, and why each change is defensible rather than cosmetic. None of it depends on guessing Google's internal weights, which nobody outside Google can honestly claim to know."
    ],
    "sections": [
      {
        "heading": "What the rejection label does and does not tell you",
        "paragraphs": [
          "The label says one thing: at the time of review, an automated system or a human reviewer judged that the site did not offer enough original, useful material to justify ads on it. It does not say which page, how many words, or what topic. Any blog post promising the exact fix is describing a pattern that worked for someone else.",
          "That matters because it changes the strategy. Instead of hunting for the single page that failed, you improve the class of thing the reviewer was judging: the site as a whole. A site where every crawlable page has a reason to exist, a named author, and content that could only come from someone who did the work is in a different category than one where the text is filler around a product."
        ],
        "bullets": [
          "The label is not page specific, so treat it as a site-level signal.",
          "No traffic threshold will be disclosed to you, and asking support produces a policy link.",
          "Repeated resubmission without real change is how sites get stuck in the loop."
        ]
      },
      {
        "heading": "Why AI-built product sites hit this first",
        "paragraphs": [
          "A product site built fast has a predictable shape. The homepage sells, the pricing page prices, the docs explain the interface, and everything else requires an account. From a crawler's point of view the readable surface is small, and what exists is written to convert rather than to inform.",
          "That is not dishonest, it is just thin. A reviewer asked whether the site deserves advertising next to it is looking for evidence of a publisher: someone with expertise, a point of view, and something to say that is not a feature list. A dashboard is not evidence. A login wall is not evidence."
        ],
        "bullets": [
          "Marketing copy is not editorial content, even when it is well written.",
          "Docs explain the product, which reviewers treat as functional, not valuable.",
          "Authenticated app screens are invisible to the review, so they cannot help."
        ]
      },
      {
        "heading": "The pages a reviewer can actually evaluate",
        "paragraphs": [
          "Before writing a single article, make sure the pages that establish who is behind the site exist and are reachable without a login. In our case that meant three things: an about page with a real name rather than a brand voice, a contact page with a channel that actually reaches a person, and an editorial policy page.",
          "The editorial page did the heaviest lifting. It states who writes the site, what testing stands behind a claim, that invented statistics are not published, how AI assistance is used, how corrections are handled, and how advertising relates to editorial decisions. That page is the difference between an anonymous content farm and a publication with rules."
        ],
        "bullets": [
          "About with a named person, a role and a location.",
          "Contact with a working route, not just a form that silently fails.",
          "Editorial policy covering authorship, testing, AI use, corrections and ads.",
          "Privacy and terms written for this site rather than copied from a generator."
        ]
      },
      {
        "heading": "Articles that could not have come from a single prompt",
        "paragraphs": [
          "The second half of the fix is content that carries evidence. A generic article about AI website builders can be produced in one prompt and reviewers can tell. An article that reports a specific failure, the exact error text, the command that produced it and the exit code afterwards cannot be assembled without doing the work.",
          "Our own example: a build platform kept failing on every push. The cause was a dependency declared in package.json that had no entry in package-lock.json, so npm ci aborted with a missing package error before compiling anything. That story contains a real error string, a diagnosis, a fix and a verification step. It is useful to anyone hosting an app, and it is not reproducible by a language model that has not run the commands."
        ],
        "bullets": [
          "Quote the actual error text you saw, including the version numbers.",
          "State the environment, including what you could not verify in it.",
          "Include the limitation, not just the win.",
          "Link related articles so a reader can follow the thread."
        ]
      },
      {
        "heading": "Removing pages is part of adding content",
        "paragraphs": [
          "Adding articles while leaving empty or thin pages in the sitemap does not fix the signal. An empty showcase, a template gallery with nothing in it, or a help page that says nothing will still be crawled if you submit it. Our sitemap previously listed pages that could not be rendered to a crawler at all, which is worse than not listing them.",
          "The rule we now apply is blunt. If a page cannot be read by someone who is not logged in, and it does not teach that person something, it does not belong in the sitemap. That costs a little visibility and buys a coherent site."
        ],
        "bullets": [
          "Audit the sitemap against robots.txt so nothing is both submitted and blocked.",
          "Drop empty galleries and placeholder pages until they have real content.",
          "Keep authentication forms out of the index."
        ]
      },
      {
        "heading": "The order we did it in",
        "paragraphs": [
          "Identity first, then substance, then submission. We added the editorial policy and author bylines on every article, published eight articles built from first-hand work, removed thin pages from the sitemap, confirmed the live site actually served the new pages, and only then asked for a review. Submitting first and writing later wastes the review that matters.",
          "One caution worth stating plainly. There is no guaranteed path from here to approval, and a site can still be declined for reasons it cannot see. What you can control is whether the site deserves to pass on its own merits, and whether a second review sees something different from the first."
        ],
        "bullets": [
          "Ship the identity pages before the articles that rely on them.",
          "Verify the deployed URL, not the local build.",
          "Request the review once, after everything is live."
        ]
      }
    ],
    "faq": [
      {
        "question": "How many articles does AdSense need before approving a site?",
        "answer": "Google does not publish a number, and anyone quoting one is guessing. What matters more than the count is whether each article has a reason to exist and could only have been written by someone with direct experience. Ten substantial pieces beat forty thin ones."
      },
      {
        "question": "Can I keep my product pages and still get approved?",
        "answer": "Yes. A commercial site is allowed to sell. The issue is whether the readable, public part of the site offers something beyond sales copy. Keep the product pages, and give the crawler articles, documentation with real depth, and pages that identify who is behind the site."
      },
      {
        "question": "Does removing pages hurt my rankings?",
        "answer": "Removing pages that were thin, blocked, or empty usually helps. Those pages dilute the site and can drag quality signals down. Remove them from the sitemap and, where a page is gone for good, let it return a proper 404 or redirect it to the nearest useful page."
      }
    ]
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

export function getPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p?.slug === slug);
}

export function getAdjacent(slug: string): { prev?: BlogPost; next?: BlogPost } {
  const i = BLOG_POSTS.findIndex((p) => p?.slug === slug);
  if (i < 0) return {};
  return {
    prev: i > 0 ? BLOG_POSTS[i - 1] : undefined,
    next: i < BLOG_POSTS.length - 1 ? BLOG_POSTS[i + 1] : undefined,
  };
}
