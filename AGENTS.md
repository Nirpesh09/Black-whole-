<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Base44 Dev Environment

- **Runtime**: Bun 1.2 (via `oven/bun:1.2-slim` Docker image) — `package-lock.json` has Replit internal registry URLs, so npm fails; `bun.lock` is clean.
- **Start**: `docker compose -f docker-compose.base44.yml up -d` — installs deps with `bun install --frozen-lockfile` then runs `bun run dev` (Vite dev server on port 3000).
- **Supabase**: The app uses Supabase for auth/data, but env vars have fallbacks so it boots without them. Publishable credentials from `.replit` are in `.env.base44-defaults`.
- **Local auth**: `src/lib/local-auth.ts` provides a localStorage-based auth system (no Supabase needed). Login/signup work entirely client-side.
- **AI features**: Require `LOVABLE_API_KEY` or `GEMINI_API_KEY` — not needed for boot; the agent shows a toast for local users.
- **Key files for auth**: `src/lib/local-auth.ts`, `src/hooks/use-auth.ts`, `src/hooks/use-me.ts`, `src/components/auth/AuthForm.tsx`, `src/routes/auth.tsx`, `src/routes/_authenticated/route.tsx`.
