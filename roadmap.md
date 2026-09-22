# Task roadmap

## In progress
- User emails: blocked until a sender domain is connected
- Vercel OAuth + one-click publish (callback route live, needs client_id/secret from user)

## Done
- Moonlit dashboard rebuild: AI Elements composer, quick prompts, attachments, real project creation, and recent live previews
- Bright focused dashboard: blue-only ambient background, central prompt, and real recent-project previews
- Dashboard refresh: smokey background, centered black prompt bar, expanded profile menu, free-provider default, black chat, and Chat/Preview/Reset controls
- Removed the selected animated logo image from the public homepage
- Provider key modal + BYOK model picker
- Contact + FAQ pages, shared public header/footer
- Docs/FAQ/Contact linked in homepage nav and footer
- Sitemap + robots updated with docs, FAQ, contact, advertising policy
- Clean sign-out helper (cancel queries, clear cache, local sign-out, redirect)
- Signup/sign-in IP rate limiting + email normalisation on top of account lockout
- Dashboard rebuild: charts, searchable/sortable project table, profile card, dark/light toggle

## Blocked
- Vercel publish needs Vercel OAuth client ID and secret

## Master prompt follow-up (open)
- [ ] A6 click-to-edit visual editing (select element in preview -> write back to source)
- [ ] A9 on-demand screenshot tool + full-size modal in the checklist
- [ ] History panel UI for checkpoints (rows + rollback already exist server-side)
- [ ] Part B dashboard design-system pass (spacing scale, icon set, scroll reveal)
- [ ] Part E AdSense content/link/mobile audit
- [ ] No real terminal: Cloudflare Workers edge runtime has no OS/child_process
- [x] Sandbox terminal — CLOSED by user choice ("keep honest in-app checks"). Implemented instead: src/lib/project-checks.server.ts (real @babel/parser script checks, real HTML nesting + inline-script checks, real JSON validation, deny-list screening) exposed as the `run_checks` agent tool. No shell exists on the edge runtime; commands are never faked.
- [x] Checkpoint history panel UI (src/components/workspace/HistoryPanel.tsx, real restore)
