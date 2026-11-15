/* Canonical "sign-in for a generated site" brief — the single source of the
 * Supabase-auth pattern for user-built sites. Used by:
 *   - the "Website with sign-in" starter template (website-templates/templates-auth.ts)
 *   - the Tools → Login section's "Add sign-in to this site" button (ToolsPanel.tsx)
 * Keep the pattern here only; both surfaces import it so they can never drift.
 *
 * How the config really works in this product (verified against the code):
 *   - Tools → Database stores the project's Supabase URL as the SUPABASE_URL
 *     config (project_configs — value readable) and the anon key as the
 *     SUPABASE_ANON_KEY secret (project_secrets — encrypted, value NEVER
 *     readable by the UI or the agent).
 *   - So a generated page reads its auth config from one BW_AUTH block the
 *     agent fills in: the URL from the project's configs, and the anon key
 *     only when the agent actually has the value. Anything missing → the
 *     page shows its setup notice instead of failing. The brief below tells
 *     the agent exactly that, and forbids inventing a key or ever shipping
 *     the service-role key in a page.
 */

// Pinned to the exact @supabase/supabase-js version in package-lock.json
// (2.110.8), pointing at the published UMD file — NOT the bare "@2" specifier
// (which floats to the newest 2.x) and NOT the bare package URL (jsDelivr
// serves that one dynamically minified, so no SRI hash can match it).
// SRI is the sha384 of that exact file, verified against two jsDelivr
// downloads on 2026-11-15. Bump version + hash together when the app's
// locked supabase-js version changes.
export const SUPABASE_JS_CDN =
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.110.8/dist/umd/supabase.js";
export const SUPABASE_JS_CDN_SRI =
  "sha384-M65KxMm/JqBppck6onbmAgPVMBHrmPCf1L17Q+71EcvI9/VVI8j5cqoxQf6lj6h2";

export const SITE_AUTH_PATTERN = `Sign-in pattern (Supabase Auth — follow it exactly):

1. Client. Load the Supabase JS client from the CDN in a script tag placed before the auth code. Use the pinned version and the SRI hash exactly as written — never the bare "@2" URL and never without the integrity attribute:
   <script src="${SUPABASE_JS_CDN}" integrity="${SUPABASE_JS_CDN_SRI}" crossorigin="anonymous"></script>
   Create exactly one client, and only when the config in step 2 is filled in:
   const sb = window.supabase.createClient(BW_AUTH.url, BW_AUTH.anonKey);

2. Config. Put this block at the top of the auth script and fill it from this project's connected-database settings (Tools -> Database):
   const BW_AUTH = { url: "", anonKey: "" };
   - url is the project's SUPABASE_URL config value.
   - anonKey is the project's Supabase anon (public) key. The anon key is safe to ship in the page — Row Level Security in Supabase is what protects the data. NEVER put the service-role key in the page, and never invent or guess a key value: if you do not have the real anon key, leave anonKey as "" and finish the rest of the build.

3. Not configured yet. If BW_AUTH.url or BW_AUTH.anonKey is empty: do not create the client, do not make any network calls, and do not throw. Where the sign-in controls would appear, show this setup notice instead, styled to match the site: "Sign-in is not set up yet. Connect a database in Tools -> Database, then paste this project's Supabase URL and anon key into the BW_AUTH config at the top of this page." The rest of the site must keep working normally.

4. Four states, driven by sb.auth.getSession() on page load and sb.auth.onAuthStateChange(...) afterwards:
   - Signed out: the header shows "Sign in" and "Create account" buttons, and the members-only section (step 5) is hidden.
   - Sign-in form: email and password fields; submit calls sb.auth.signInWithPassword({ email, password }). On error, show the real error message returned by Supabase in the form. On success, close the form and switch to the signed-in state.
   - Sign-up form: email and password fields; submit calls sb.auth.signUp({ email, password }). If it returns a user but no session, show "Check your email to confirm your account, then sign in." If it returns a session, switch to the signed-in state.
   - Signed in: the header shows the signed-in user's email and a "Sign out" button that calls sb.auth.signOut(); the members-only section is visible.
   Put both forms in one panel (a modal or an inline section) with a plain toggle between "Sign in" and "Create account", in the site header area.

5. Members-only section. Include a section with id="members" that is only visible while signed in. When signed out, show one line in its place: "Members only — sign in to view this section." Give it real content for this site (for example a welcome panel showing the signed-in email and a short list of member updates), not lorem ipsum.

6. Styling. Match the site's existing design and colours. Do not introduce new colours, gradients, or a separate visual style for the auth UI.

7. In your reply to the user, state plainly whether the BW_AUTH config was filled in or left empty. If it was left empty, give the one remaining step in one line: which value to paste (their Supabase project's anon key, from Supabase -> Settings -> API) and where (the BW_AUTH block at the top of the page).`;

/** Brief sent to the agent when the user clicks "Add sign-in to this site"
 *  in Tools → Login. The connect-a-database step comes first when the
 *  project has no database connected yet. */
export function buildAddLoginBrief({ hasDatabase }: { hasDatabase: boolean }): string {
  if (hasDatabase) {
    return [
      "Add sign-in to this site, following the pattern below.",
      "This project already has a database connected (Tools -> Database). Read the project's configs with the manage_config tool (action: list) and use the SUPABASE_URL value as BW_AUTH.url. The SUPABASE_ANON_KEY secret value is encrypted and never readable, so unless the anon key value is already known in this conversation, leave BW_AUTH.anonKey as \"\" — the page will show its setup notice — and give me the one paste step described in point 7 of the pattern.",
      SITE_AUTH_PATTERN,
    ].join("\n\n");
  }
  return [
    "Add sign-in to this site, following the pattern below — but this project has no database connected yet, so start with that:",
    "First, tell me to connect one: Tools -> Database -> Connect Supabase, using my own Supabase project's URL and anon key (from Supabase -> Settings -> API). If I paste the values here instead, store the URL with the manage_config tool (key SUPABASE_URL) and the anon key with the manage_secret tool (key SUPABASE_ANON_KEY). Once connected, use the SUPABASE_URL config value as BW_AUTH.url; if you still do not have the anon key value, leave BW_AUTH.anonKey as \"\" as the pattern describes.",
    SITE_AUTH_PATTERN,
  ].join("\n\n");
}

/** Full build brief for the "Website with sign-in" starter template. The
 *  template's project prompt — the template flow starts the agent from it. */
export const SITE_WITH_SIGNIN_TEMPLATE_PROMPT = [
  "Build a complete website for \"Memberbase\", a membership site for a professional community: members join, sign in, and get a private members area. Design language: clean and minimal, generous whitespace, crisp typography, subtle hairline borders. Palette: pure black background with white text and neutral zinc accents — no colour washes, no gradients. Page sections in order: sticky header (logo, nav links, and the sign-in controls from the pattern below); hero explaining the community with a \"Create account\" call to action; a 3-card benefits row; a how-it-works band in 3 steps; the members-only section from the pattern below; simple pricing (Free and Member tiers); FAQ accordion; footer. Realistic polished copy throughout — no lorem ipsum. Fully responsive from mobile to desktop.",
  "Sign-in is a core feature of this site, not an add-on. Implement it by following this pattern exactly:",
  SITE_AUTH_PATTERN,
].join("\n\n");
