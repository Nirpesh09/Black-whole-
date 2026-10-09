// Cookie Policy — Black Whole (AI website builder)
import { createFileRoute } from "@tanstack/react-router";
import { PolicyLayout, Section } from "@/components/global/PolicyLayout";
import { openCookieSettings } from "@/components/ads/CookieBanner";

export const Route = createFileRoute("/cookies")({
  component: CookiesPage,
  head: () => ({
    meta: [{ title: "Cookie Policy — Black Whole" }],
  }),
});

function CookiesPage() {
  return (
    <PolicyLayout title="Cookie Policy">
      <Section title="What cookies are">
        <p>
          Cookies are small text files stored on your device by your browser. We also use
          browser local storage for the same kinds of purposes. This policy explains what
          we store and why.
        </p>
      </Section>

      <Section title="Necessary — always on">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-zinc-200">Authentication session</strong> — keeps you
            signed in (Supabase auth tokens).
          </li>
          <li>
            <strong className="text-zinc-200">Bot protection</strong> — Cloudflare Turnstile
            verifies you are human before loading the site.
          </li>
          <li>
            <strong className="text-zinc-200">Consent memory</strong> — remembers the cookie
            choices you made in our consent banner.
          </li>
        </ul>
        <p>These are required for the site to work and cannot be switched off.</p>
      </Section>

      <Section title="Analytics — only with your consent">
        <p>
          If you accept analytics cookies, we measure anonymous usage (pages visited,
          features used) to improve Black Whole. No advertising identifiers are involved.
        </p>
      </Section>

      <Section title="Advertising — only with your consent">
        <p>
          If you accept advertising cookies, Google AdSense may set cookies to show
          personalized ads and measure their performance, under Google&apos;s own privacy
          policy. Ads only load after you consent — never before.
        </p>
      </Section>

      <Section title="Managing your choices">
        <p>
          You can change your mind at any time:{" "}
          <button
            onClick={() => openCookieSettings()}
            className="underline decoration-zinc-700 underline-offset-2 hover:text-zinc-200"
          >
            open cookie settings
          </button>
          . You can also block or delete cookies in your browser settings, though parts of
          the site may stop working if you block necessary cookies.
        </p>
      </Section>
    </PolicyLayout>
  );
}
