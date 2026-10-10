# Website Templates (204)

Ready-made website designs for Black Whole. Each template is a complete,
curated build brief — name, positioning, design language, palette and full
section plan.

## For users

Browse `/templates`, hover a card to see the design mockup, hit
**Use this template** — the builder opens with the full brief prefilled and
starts generating the site.

## For the site builder agent

When the user picks a template (via `?template=<id>`), the template's
`prompt` is the build brief. Follow it faithfully: the palette, the section
order and the design language are the template's identity. Expand the copy,
keep the structure.

`catalog.ts` exports `WEBSITE_TEMPLATES`, `WEBSITE_CATEGORIES`, `WEBSITE_COUNT`.
