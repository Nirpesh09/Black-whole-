---
name: React Email entities resolution
description: Legacy React Email imports need the package-owned entities v4 entry points when the app also uses entities v6.
---

When the app includes both React Email and Markdown rendering, resolve React Email's `entities/lib/*` imports to its compatible v4 dependency rather than the root v6 package.

**Why:** The root dependency may satisfy the Markdown renderer but no longer expose the legacy `lib` paths expected by `@react-email/render`, causing Nitro production builds to fail even after Vite transforms succeed.

**How to apply:** Keep the resolution scoped to React Email in the Vite alias; do not globally downgrade the Markdown renderer's entities dependency.