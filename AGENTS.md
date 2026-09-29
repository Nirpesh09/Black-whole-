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

- The project workspace begins in chat-only mode and opens the split preview only after completed, passing agent checks; this prevents an empty preview or a partial edit from appearing as a finished build.
- The full activity view derives from streamed agent parts through the shared activity model; this keeps steps, commands, tasks, and diffs grounded in real execution rather than simulated progress.
