import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, Table, Note, DocVideo } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/security")({
  head: () => ({
    meta: [
      { title: "Security and privacy in Black Whole" },
      {
        name: "description",
        content:
          "How Black Whole protects accounts and data: password breach checks, two-factor authentication, biometric admin access, encrypted project secrets, and…",
      },
      { property: "og:title", content: "Security and privacy in Black Whole" },
      {
        property: "og:description",
        content:
          "Account protection, encrypted credentials, data isolation, and what Black Whole does with your content.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/security" }],
  }),
  component: Security,
});

function Security() {
  return (
    <article>
      <DocTitle kicker="Reference">Security and privacy</DocTitle>
      <Lead>
        Black Whole holds two things worth protecting: access to your account, and the provider credentials
        you connect to it. This page describes, concretely, what protects each of them — and what
        Black Whole does and does not do with the content you create.
      </Lead>
      <DocVideo
        src="/docs/video/security-demo.mp4"
        poster="/docs/video/security-demo.jpg"
        title="Security in one clip"
        caption="Encrypted, access-controlled, and private by default."
      />

      <H2 id="accounts">Account protection</H2>
      <Table
        head={["Control", "How it works"]}
        rows={[
          ["Breach-checked passwords", "Every new password is checked server-side against a database of passwords exposed in public breaches. Matches are rejected outright."],
          ["Password strength", "Length and composition are enforced on the server, so the rule cannot be bypassed by editing the page."],
          ["Two-factor authentication", "Optional TOTP through any authenticator app, with one-time recovery codes stored only as hashes."],
          ["Login attempt logging", "Successes and failures are recorded with time and network origin so unusual access is visible."],
          ["Rate limiting", "Repeated failed attempts from one network trigger a temporary block rather than allowing unlimited guessing."],
        ]}
      />

      <H3>Turning on two-factor authentication</H3>
      <P>
        Open your settings, choose the security tab, and scan the code with your authenticator app.
        Save the recovery codes somewhere safe before you finish — they are the only way back into
        the account if you lose the device, and Black Whole stores only their hashes, so they cannot be
        recovered or re-shown.
      </P>

      <H2 id="keys">Project secrets</H2>
      <P>
        Secrets you add in Tools → Secrets are encrypted with AES-256-GCM before storage. The
        encryption key exists only in the server environment. The stored value is authenticated
        ciphertext, so any tampering causes decryption to fail rather than silently produce a
        different value.
      </P>
      <UL>
        <li>Values are never shown again after you save them, never printed into chat, and never written into the published site&apos;s visible output.</li>
        <li>No log line, error message, or support view exposes a full secret.</li>
        <li>Deleting a secret takes effect immediately.</li>
      </UL>
      <Note title="If a secret is ever exposed">
        Rotate it at the service that issued it first, then update it in Tools → Secrets.
        Deleting it from Black Whole removes Black Whole&apos;s copy but cannot invalidate copies elsewhere.
      </Note>

      <H2 id="isolation">Data isolation</H2>
      <P>
        Every table holding user data enforces row-level security in the database itself. A query
        for someone else's projects, messages, or connections returns nothing, regardless of what
        the application code asks for. The rule is enforced at the storage layer, not by trusted
        application logic, so a bug in the app cannot leak another account's rows.
      </P>

      <H2 id="admin">Administrative access</H2>
      <P>
        The administration console is not reachable from any link, menu, or navigation item. Opening
        it requires all three of: a signed-in account, an administrator role recorded in a dedicated
        roles table, and a fresh biometric verification — a face or fingerprint scan performed by
        your own device — or a two-factor code as a fallback.
      </P>
      <UL>
        <li>Verification grants a session that expires after thirty minutes of inactivity.</li>
        <li>Every entry attempt, successful or not, is logged.</li>
        <li>Repeated failures block the network temporarily.</li>
        <li>A signed-in session alone is never sufficient — role and fresh verification are both required.</li>
      </UL>

      <H2 id="content">What Black Whole does with your content</H2>
      <UL>
        <li>Your prompts and generated files belong to you.</li>
        <li>Projects are private until you choose to publish them.</li>
        <li>Content is sent to the model provider you selected, in order to fulfil your request, and to no one else.</li>
        <li>Model calls run on Black Whole's hosted capacity. Your prompts and files are not sold, and are used only to serve your own work.</li>
      </UL>
      <P>
        Full terms are in the{" "}
        <Link to="/privacy" className="font-medium text-[#B23A18] underline">
          privacy policy
        </Link>{" "}
        and{" "}
        <Link to="/terms" className="font-medium text-[#B23A18] underline">
          terms of service
        </Link>
        .
      </P>

      <H2 id="report">Reporting a vulnerability</H2>
      <P>
        If you find a security issue, report it privately through the contact address on the{" "}
        <Link to="/about" className="font-medium text-[#B23A18] underline">
          about page
        </Link>{" "}
        rather than posting it publicly. Include the steps to reproduce it. Reports are read and
        acted on.
      </P>
    </article>
  );
}
