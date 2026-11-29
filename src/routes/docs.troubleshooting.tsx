import { createFileRoute, Link } from "@tanstack/react-router";
import { DocTitle, Lead, H2, H3, P, UL, OL, Note } from "@/components/docs/doc-ui";

export const Route = createFileRoute("/docs/troubleshooting")({
  head: () => ({
    meta: [
      { title: "Troubleshooting Black Whole — Fixes for common problems" },
      {
        name: "description",
        content:
          "Fixes for the most common Black Whole problems: failed builds, sign-in trouble, blank previews, publishing issues, and GitHub sync errors.",
      },
      { property: "og:title", content: "Troubleshooting Black Whole — Fixes for common problems" },
      {
        property: "og:description",
        content: "Diagnose failed builds, key errors, sign-in trouble, and publishing problems.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/docs/troubleshooting" }],
  }),
  component: Troubleshooting,
});

function Troubleshooting() {
  return (
    <article>
      <DocTitle kicker="Reference">Troubleshooting</DocTitle>
      <Lead>
        Most problems fall into a handful of categories, and the error Black Whole shows you is the real
        one from the underlying service. Reading it carefully usually points straight at the fix.
        This page covers the cases that come up most often.
      </Lead>

      <H2 id="build-failed">A build stopped with a red step</H2>
      <P>
        The failing step names what went wrong. There are four common causes and they have different
        fixes:
      </P>
      <UL>
        <li>
          <strong>Rejected credentials.</strong> The provider refused the key. Check it is still
          active in the provider's dashboard and that billing is set up on that account.
        </li>
        <li>
          <strong>Rate limited.</strong> Your provider is throttling requests. Wait a minute and try
          again, or raise the limit on your provider account.
        </li>
        <li>
          <strong>Quota or spend limit reached.</strong> Your provider stopped serving requests
          because a cap was hit. Raise the cap or wait for the period to reset.
        </li>
        <li>
          <strong>The model returned something unusable.</strong> Rare, and usually fixed by simply
          sending the request again or switching to a stronger model.
        </li>
      </UL>
      <Note title="Credits are not taken for failures">
        A build that ends in an error does not consume credits. You do not need to ask for a refund
        for a failed run.
      </Note>

      <H2 id="secrets">A site feature says a secret is missing</H2>
      <P>
        If the site you built calls an outside service (payments, email, maps) and it fails,
        check <strong>Tools → Secrets</strong> inside that project. The name must match exactly
        what the code reads — a typo in the name is the most common cause. Values are never
        shown again after you save them, so if you are unsure, paste it fresh.
      </P>

      <H2 id="signin">I cannot sign in</H2>
      <H3>Wrong password</H3>
      <P>
        Use the forgotten-password link to receive a reset email. Check the spam folder if it does
        not arrive within a couple of minutes.
      </P>
      <H3>Two-factor code refused</H3>
      <P>
        Authenticator codes depend on the clock. If your phone's time is even slightly off, codes
        fail. Turn on automatic time in your phone's settings. If you have lost the device entirely,
        use one of the recovery codes you saved when enabling two-factor.
      </P>
      <H3>Temporarily blocked</H3>
      <P>
        Repeated failed attempts block a network for a period. Wait for the stated time; the block
        clears on its own.
      </P>

      <H2 id="biometric">Face or fingerprint sign-in will not start</H2>
      <UL>
        <li>It only works on a secure connection — an https address, or localhost during development.</li>
        <li>It is blocked inside embedded preview frames. Open the page in its own browser tab.</li>
        <li>The device must actually have a scanner set up at the operating-system level.</li>
        <li>If none of that applies, use the two-factor code fallback shown on the same screen.</li>
      </UL>

      <H2 id="preview">The preview is blank or looks broken</H2>
      <OL>
        <li><strong>The split preview has never opened.</strong> A new Studio project starts in chat. Read the last verification step. If it failed, expand its result and ask for a repair using that error before starting another build.</li>
        <li><strong>The preview opened but nothing renders.</strong> On desktop, open the browser developer tools, select the preview frame in Console and reload. Copy the first error and the filename into Studio. Remove any tokens or personal data before sharing.</li>
        <li><strong>Only one asset is missing.</strong> In Network, reload and select the failed request. A 404 for an image usually means the requested path differs from the saved filename. Compare its capitalization and extension in Files.</li>
        <li><strong>The page renders but an action fails.</strong> Give the agent a repeatable check, for example “At mobile width, tap Menu, then About. The menu stays open and covers the page. Change the navigation component and verify that sequence.”</li>
      </OL>

      <H2 id="publishing">Publishing problems</H2>
      <UL>
        <li>
          <strong>Changes are not showing.</strong> Publishing is a deliberate step. Edits stay
          private until you press Publish again.
        </li>
        <li>
          <strong>The live site differs from the preview.</strong> You are seeing the last published
          version. Republish to bring them in line.
        </li>
        <li>
          <strong>A custom domain is not resolving.</strong> DNS changes take time to spread and are
          configured at your registrar, not in Black Whole. See{" "}
          <Link to="/docs/publishing" className="font-medium text-[#B23A18] underline">
            Publishing and GitHub
          </Link>
          .
        </li>
      </UL>

      <H2 id="github">GitHub sync errors</H2>
      <UL>
        <li>Reconnect GitHub if the authorisation was revoked or expired.</li>
        <li>Confirm your account can write to the repository you selected.</li>
        <li>If a push is rejected, pull first — the repository has changes Black Whole does not have yet.</li>
      </UL>

      <H2 id="still-stuck">Still stuck</H2>
      <P>
        Note the exact wording of the error, what you did immediately before it, and which model or
        key you were using, then get in touch through the address on the{" "}
        <Link to="/about" className="font-medium text-[#B23A18] underline">
          about page
        </Link>
        . Those three details resolve most reports on the first reply.
      </P>
    </article>
  );
}
