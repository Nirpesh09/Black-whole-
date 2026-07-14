---
name: Warp Master expansion
description: What was built for the Warp Master full-execution upgrade
---

# Warp Master Full Execution Expansion

## What was built
- `src/lib/warp-master.functions.ts` — Expanded plan schema and executor: read_file, write_file, delete_file, list_files, run_shell, run_sql, install_package, remove_package, git_commit_push, git_rollback, delete_users, plus existing user management actions.
- `src/routes/_authenticated/warp-master.tsx` — Pure-white 4K redesign, indigo accent (#4338CA), diff view for file writes, tabbed UI (console/log/settings), skip-confirm toggle.
- `src/lib/ai-gateway.server.ts` — Added `callGeminiDirect()` using GEMINI_API_KEY via @google/genai, falls back to Lovable gateway.

**Why:** callGeminiDirect falls back gracefully so the app never hard-fails without the key.

## Protected boundary
AUTH_PROTECTED_FILES in warp-master.functions.ts blocks write_file/delete_file on:
- src/lib/warp-master.functions.ts
- src/lib/admin.functions.ts

Shell commands matching assertOwner/amIOwner patterns are also blocked.

## SQL execution
- DDL (CREATE/ALTER/DROP): creates migration file in supabase/migrations/ and tries `supabase db push`
- DML: calls supabase REST `/rest/v1/rpc/exec_sql` (requires an exec_sql RPC to exist in the database)
