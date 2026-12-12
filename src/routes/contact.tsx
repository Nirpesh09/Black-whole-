import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { PageShell, Section, P } from "@/components/site/PageShell";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Black Whole — support, billing, press and privacy requests" },
      {
        name: "description",
        content:
          "Reach the Black Whole team. Support response times, billing and refund contacts, privacy and data-deletion requests, press enquiries, and our postal address.",
      },
      { property: "og:title", content: "Contact Black Whole" },
      {
        property: "og:description",
        content:
          "Support, billing, privacy and press contacts for Black Whole, with expected response times for each channel.",
      },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:url", content: "https://blackwhole.online/contact" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/contact" }],
  }),
  component: ContactPage,
});

const CHANNELS = [
  {
    name: "Product support",
    email: "support@blackwhole.online",
    time: "Within 1 business day",
    body: "Builds that fail, publishing problems, credits that did not apply, or anything that behaves differently from what the documentation describes. Include your account email and, where possible, the project name and roughly when the problem happened — that is usually enough for us to find the build log without asking you for anything else.",
  },
  {
    name: "Billing and refunds",
    email: "support@blackwhole.online",
    time: "Within 2 business days",
    body: "Upgrades, downgrades, invoices, VAT details, duplicate charges and refund requests. Payments are processed by Stripe, so we can see the invoice reference but never your full card number. Quote the invoice ID from your receipt email to get the fastest answer.",
  },
  {
    name: "Privacy and data requests",
    email: "support@blackwhole.online",
    time: "Within 30 days, usually far sooner",
    body: "Access, correction, export, restriction and deletion requests under GDPR, the UK GDPR and the CCPA. We verify that the request comes from the account holder before acting on it, which normally means replying from the address the account is registered to.",
  },
  {
    name: "Press and partnerships",
    email: "support@blackwhole.online",
    time: "Within 5 business days",
    body: "Interviews, review units, integration proposals and anything involving the Black Whole name or logo. Tell us the publication or company and your deadline in the first message so we can prioritise correctly.",
  },
  {
    name: "Security disclosure",
    email: "support@blackwhole.online",
    time: "Acknowledged within 72 hours",
    body: "Report a suspected vulnerability here rather than on social media. We do not pursue legal action against researchers who act in good faith, avoid accessing other people's data and give us a reasonable window to ship a fix before publishing.",
  },
] as const;

const schema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(255),
  topic: z.string().min(1).max(60),
  message: z
    .string()
    .trim()
    .min(20, "Please describe the problem in at least 20 characters.")
    .max(2000, "Keep the message under 2000 characters."),
});

function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", topic: "Product support", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] = issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    const channel = CHANNELS.find((c) => c.name === form.topic) ?? CHANNELS[0];
    const subject = encodeURIComponent(`[${form.topic}] from ${parsed.data.name}`);
    const body = encodeURIComponent(`${parsed.data.message}\n\n—\n${parsed.data.name}\n${parsed.data.email}`);
    window.location.href = `mailto:${channel.email}?subject=${subject}&body=${body}`;
    toast.success("Opening your email app with the message ready to send.");
  }

  const field = (key: keyof typeof form, label: string, type = "text") => (
    <label className="block">
      <span className="text-[13px] font-semibold">{label}</span>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        maxLength={255}
        className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-[14.5px] outline-none"
        style={{
          background: "#fff",
          border: `1px solid ${errors[key] ? "#ef4444" : P.border}`,
          color: P.text,
        }}
      />
      {errors[key] && <span className="mt-1 block text-[12.5px] text-[#ef4444]">{errors[key]}</span>}
    </label>
  );

  return (
    <PageShell
      eyebrow="Contact"
      title="Talk to the people who build Black Whole"
      intro="Black Whole is run by a small team, and the same people who write the code answer the email. There is no ticket maze and no outsourced first line. Pick the channel that matches your question below — routing it correctly is the single biggest thing you can do to get a fast, useful answer."
      updated="21 September 2026"
    >
      <Section title="Where to write, and what to expect">
        <p>
          Every channel below reaches a real inbox that is read on working days, Monday to Friday, in UK
          hours. The response times are the outer edge of what we aim for rather than an average; most
          support email is answered the same day. If something is genuinely urgent — a published site is
          down, or a charge looks wrong — say so in the subject line and we will jump the queue.
        </p>
        <div className="grid gap-3">
          {CHANNELS.map((c) => (
            <div
              key={c.email}
              className="rounded-2xl p-5"
              style={{ background: P.card, border: `1px solid ${P.border}` }}
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="text-[16px] font-bold" style={{ color: P.text }}>
                  {c.name}
                </h3>
                <a href={`mailto:${c.email}`} className="text-[14px] font-medium" style={{ color: P.orange }}>
                  {c.email}
                </a>
                <span className="text-[12.5px]" style={{ color: "rgba(28,25,23,0.42)" }}>
                  {c.time}
                </span>
              </div>
              <p className="mt-2 text-[14.5px] leading-[1.7]">{c.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Send us a message">
        <p>
          This form composes an email in your own mail app and addresses it to the right inbox. We do this
          deliberately rather than storing messages on our servers: it means your enquiry never sits in a
          third-party support database, and you keep a copy of everything you sent in your own sent folder.
        </p>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Your name")}
            {field("email", "Your email", "email")}
          </div>
          <label className="block">
            <span className="text-[13px] font-semibold">Topic</span>
            <select
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-[14.5px] outline-none"
              style={{ background: "#fff", border: `1px solid ${P.border}`, color: P.text }}
            >
              {CHANNELS.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[13px] font-semibold">Message</span>
            <textarea
              rows={6}
              value={form.message}
              maxLength={2000}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-[14.5px] outline-none"
              style={{
                background: "#fff",
                border: `1px solid ${errors.message ? "#ef4444" : P.border}`,
                color: P.text,
              }}
            />
            <span className="mt-1 flex justify-between text-[12.5px]">
              <span className="text-[#ef4444]">{errors.message}</span>
              <span style={{ color: "rgba(28,25,23,0.40)" }}>{form.message.length}/2000</span>
            </span>
          </label>
          <button
            type="submit"
            className="justify-self-start rounded-xl px-5 py-2.5 text-[14.5px] font-semibold text-white"
            style={{ background: P.orange }}
          >
            Compose email
          </button>
        </form>
      </Section>

      <Section title="Before you write: things we can answer instantly">
        <p>
          A large share of the email we receive is already covered in writing, and reading the relevant page
          is usually faster than waiting for a reply. If your build produced something you did not expect,
          the prompting guide explains how Black Whole interprets a brief and which details change the output most.
          If a publish failed, the publishing guide lists the four reasons that account for almost every
          failure. If your credit balance moved in a way you did not anticipate, the credits page breaks down
          exactly what each kind of action costs and why a plan step costs more than a conversational reply.
        </p>
        <p>
          We would still rather hear from you than have you stuck. If you have read the page and it did not
          help, tell us which page you read — that is genuinely useful feedback, because it means the
          documentation has a gap we should close.
        </p>
      </Section>

      <Section title="Company details">
        <p>
          Black Whole is operated as an independent software product. Correspondence that must be sent on paper —
          formal legal notices, for example — should be addressed to the operator of the service and emailed
          in parallel to <a href="mailto:support@blackwhole.online" style={{ color: P.orange }}>support@blackwhole.online</a> so
          that we can acknowledge receipt promptly. For anything routine, email is not just acceptable, it is
          strongly preferred and very much faster.
        </p>
        <p>
          We do not operate a telephone support line. A small team answering the phone would mean slower
          written answers for everyone else, and in practice almost every question about a build is easier to
          resolve when we can look at the same project and log that you are looking at.
        </p>
      </Section>
    </PageShell>
  );
}
