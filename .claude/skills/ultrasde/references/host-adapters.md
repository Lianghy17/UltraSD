# Cross-Host Subagent & Workspace Isolation Adapters

UltraSDE abstracts role execution across **Antigravity**, **Claude Code**, **Codex**, and **T3 Code** so the same `.ultrasde/` protocol governs every host platform.

---

## 1. Universal Subagent Handoff Packet

Whenever spawning ANY subagent on ANY host, construct its prompt with this self-contained packet (subagents do NOT share your conversation history):

```markdown
You are acting as UltraSDE Role: [<ROLE_ID> - <ROLE_TITLE>].
Project Root: <PROJECT_DIR>

1. Read your single source of truth contracts first:
   - <PROJECT_DIR>/.ultrasde/contracts/PRD.md
   - <PROJECT_DIR>/.ultrasde/contracts/ARCHITECTURE.md
2. Strict Ownership Boundary:
   - You MAY ONLY create or modify files under: <OWNED_PATHS>
   - Do NOT edit files outside your owned boundary or alter frozen contracts.
3. Task Assignment (<TASK_ID>):
   <CONCRETE_TASK_INSTRUCTIONS>
4. Verification Requirement:
   Run `<VERIFICATION_CMD>` before finishing and return:
   - Summary of artifacts/files changed
   - Verification output
   - Any contract ambiguity discovered (do not guess silently)
```

---

## 2. Host-Specific Invocation Recipes

### A. Antigravity (`define_subagent` + `invoke_subagent`)
- **Read-Only Discovery / Review Roles (`market-intel`, `red-team`)**:
  - Invoke `research` subagent (or `define_subagent` with `EnableWriteTools: false` for pure critique, and `search_web` in main or write-enabled intel agent when live web lookup is required).
- **Parallel Coding & QA Roles (`fe-dev`, `be-dev`, `qa-engineer`, `ux-prototyper`)**:
  - Define reusable role subagent via `define_subagent({ Name: "ultrasde-worker", EnableWriteTools: true })`.
  - Invoke concurrent tasks in parallel within the same turn via `invoke_subagent`.
  - Enforce conflict isolation via **disjoint `<OWNED_PATHS>`** registered in `ultrasde.mjs task --add --paths ...` (or `Workspace: "share"` / `"branch"` when touching shared build files, merging back after QA).

### B. Claude Code (`Agent` / `Task` tool)
- **Discovery / Review**: Spawn parallel `Explore` or general `Agent` subagents (`subagent_type: "general-purpose"`) writing reports to `.ultrasde/`.
- **Parallel FE/BE Coding**:
  - If disjoint directories (`public/` vs `server/`): invoke multiple `Agent` tool calls in a single response with strict `<OWNED_PATHS>`.
  - If overlapping files: pass `isolation: "worktree"` on the `Agent` tool call, then review and merge the returned worktree branch before `QA`.

### C. OpenAI Codex CLI / Codex Agent (`spawn_agent` / Git Worktree)
- Use `spawn_agent` for parallel role execution and wait on completion notifications.
- Where concurrent edits could overlap, create temporary worktrees under `.ultrasde/worktrees/<task-id>` (`git worktree add`), run verification inside the worktree, and merge cleanly via PMO integration step.

### D. Single-Agent Fallback Mode
- If running inside a restricted environment without subagent tools, execute roles sequentially by explicitly adopting each role's checklist, enforcing `ultrasde.mjs phase` gates between checkpoints, and persisting all intermediate `.ultrasde/` artifacts to disk.

---

## 3. Cross-OS Shell & Verification Portability Rules (RSI Hardened)

- **Windows PowerShell ExecutionPolicy Safety**: On Windows PowerShell 5.1, calling `npm test` may invoke `npm.ps1` and fail under restricted execution policy. Always prefer direct runtime invocation (`node --test tests/*.test.mjs`, `node scripts/smoke.mjs`) or `npm.cmd test`.
- **PowerShell Command Chaining**: Never assume bash `&&` works in Windows PowerShell 5.1; use `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }` or multi-line statements.
