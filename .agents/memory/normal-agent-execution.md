---
name: Normal Agent execution
description: Durable rule for truthful file operations and execution status in the Normal Agent
---

# Normal Agent execution

The Normal Agent must persist each generated project file before its build tool returns success. The UI may only show a completed file step when the backend has completed that read or write, and tool failures must flow through as real error states.

**Why:** The earlier implementation stored generated files only in preview/chat metadata, which made labels such as “Writing file” look successful even when no durable project file existed.

**How to apply:** Keep intent classification ahead of tool exposure, use the existing project ownership boundary for durable file records, and derive execution rows from backend operation results rather than predicted file lists.