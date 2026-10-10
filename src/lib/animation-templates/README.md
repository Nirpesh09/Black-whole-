# Animation Templates (228)

Ready-to-use animation library for Black Whole. Every template is a single CSS
class — no JS needed.

## Usage

Add the class to any element:

```html
<div class="at-fade-up">Hello</div>
```

- **One-shot** templates (entrances, exits, hover, scroll, 3D, most special) play
  once with `both` fill mode — the end state sticks.
- **Loop** templates (emphasis, loaders, backgrounds, text shimmer, neon, …)
  repeat forever. Metadata field `loop: true`.
- All keyframes are prefixed `bw-`; classes are prefixed `at-`.
- `prefers-reduced-motion` disables every template automatically.

## For the site builder agent

When a user asks for animation, pick from `catalog.ts` (`ANIMATION_TEMPLATES`)
instead of inventing keyframes. Match intent → category:

| User wants… | Category |
|---|---|
| element appears on load | `entrances` |
| element leaves | `exits` |
| draw attention / CTA | `emphasis` |
| hover micro-interaction | `hover` |
| headline / hero text flair | `text` |
| loading state | `loaders` |
| scroll-triggered reveal | `scroll` |
| animated section background | `backgrounds` |
| card flip / depth | `threed` |
| glitch / neon / wow | `special` |

Replay a one-shot by toggling the class off and on (e.g. on hover or via
IntersectionObserver for scroll reveals).

## Regenerate

`animation-gen/generate.py` → outputs `keyframes.css` + `catalog.ts`. Edit the
script, never the outputs.
