# Task roadmap

## In progress
- Vercel OAuth + one-click publish (callback route live, needs client_id/secret from user)

## Done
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
- [ ] Real per-project sandbox terminal (streamed stdout/stderr, resource limits, egress logging, deny-list) — BLOCKED: needs an external sandbox provider (E2B / Daytona / Fly machines) + API key; edge runtime cannot execute commands
