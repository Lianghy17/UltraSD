# Contributing to UltraSDE

Thank you for helping make **UltraSDE** the gold-standard open-source AI Co-Founder & Autonomous Software Engineering Studio Skill!

---

## 1. Design Principles (Must Preserve)

1. **Zero External Runtime Dependencies**: `skills/ultrasde/scripts/*.mjs` and `bin/ultrasde-cli.mjs` must run cleanly on stock `Node.js >= 18` across Windows, macOS, and Linux without `npm install`.
2. **Progressive Disclosure**: Keep [`skills/ultrasde/SKILL.md`](./skills/ultrasde/SKILL.md) concise and high-signal so it never bloats the primary session's context window; place detailed rubrics in `skills/ultrasde/references/`.
3. **Mechanical Gates Over Wishful Prompts**: Whenever a multi-agent failure mode can be prevented deterministically (contract drift, route omission, stale QA report, client secret leak, overlapping file writes), enforce it in [`ultrasde.mjs`](./skills/ultrasde/scripts/ultrasde.mjs) and add a unit test in [`tests/ultrasde-cli.test.mjs`](./tests/ultrasde-cli.test.mjs).
4. **Anti-Sycophancy & Plain-Language UX**: Internal roles speak strict engineering contracts; user-facing responses must stay jargon-free, honest, and decision-oriented.

---

## 2. High-Value Contribution Areas

- **New Domain Guardrails & Redlines**: Healthcare/HIPAA privacy rules, GDPR/PII protection, payment/fintech compliance patterns, mobile app store review checklists.
- **Additional Host Adapters**: Cursor, Windsurf, Cline, Roo Code, Zed Agent, Aider recipes in [`host-adapters.md`](./skills/ultrasde/references/host-adapters.md).
- **New RSI Stress-Test Cases**: Run an isolated low-reasoning, non-web-searching simulated novice user against UltraSDE on a new software archetype (CLI tool, browser extension, data pipeline, mobile app) and turn any newly uncovered friction into a deterministic gate improvement.

---

## 3. Local Verification Checklist Before Opening a PR

```bash
# 1. Sync workspace skill copies (.agents/skills/ultrasde & .claude/skills/ultrasde)
npm run install:local

# 2. Run CLI gate engine tests + all 3 benchmark case E2E suites
npm run test:all

# 3. Verify CLI doctor
node bin/ultrasde-cli.mjs doctor
```
