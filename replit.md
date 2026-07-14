# WARP — AI Website Builder

An AI-powered website builder ("Warp your idea into a website — in seconds") built with TanStack Start, React 19, Supabase, and Stripe. Originally created with [Lovable](https://lovable.dev).

## Stack

- **Framework**: TanStack Start (SSR) + React 19
- **Styling**: Tailwind CSS v4 + Radix UI
- **Auth & Database**: Supabase (project ID: `eaeluuiwakbgtcdlytia`)
- **Payments**: Stripe
- **AI**: OpenAI + Google Gemini via Vercel AI SDK
- **Build tool**: Vite 8

## Running the app

```bash
npm run dev
```

The dev server starts on port 5000. The workflow "Start application" runs `npm run dev`.

## Environment variables

The following are already set in `.env`:
- `SUPABASE_URL` / `VITE_SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_PROJECT_ID` / `VITE_SUPABASE_PROJECT_ID`

AI features (prompt analysis, project generation) require API keys not yet present:
- `OPENAI_API_KEY` — for GPT-4o-mini model
- `GOOGLE_GENERATIVE_AI_API_KEY` — for Gemini Flash model
- `STRIPE_SECRET_KEY` / `VITE_STRIPE_PUBLISHABLE_KEY` — for payments

## Project structure

- `src/routes/` — file-based routes (TanStack Router)
- `src/components/` — UI components (cosmic-themed design system)
- `src/lib/` — server functions (projects, agents, auth)
- `src/hooks/` — React hooks
- `server/` — SSR server entry

## Notes

- The hydration mismatch warning in the browser console is a cosmetic artifact from the Lovable source-tagger (`data-tsd-source`) and does not affect functionality.
- The `.gitignore` excludes `.env` — add secrets via Replit's Secrets panel for production use.

## User preferences
