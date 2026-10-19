# Rules for building polarbear-ui

You are building the PolarBear web platform. The specification is `docs/UI-SPEC.md`.
Read it fully before writing code. It is the source of truth; when this file and the
spec disagree, the spec wins. When the spec is silent, choose the simplest option and
record the choice in the pull request description.

## Workflow

0. Build Phase 1 only. Appendix A of the spec is context for the future, never scope:
   do not build, stub or scaffold anything from it.
1. Work one milestone at a time, in the order of spec section 14. Never start the next
   milestone before the current one is merged.
2. Create a branch per change: `feat/<topic>`, `fix/<topic>` or `docs/<topic>`.
3. Plan before code (superpowers brainstorming and writing-plans skills). Build test
   first (superpowers test-driven-development). Keep every diff minimal (ponytail).
4. Open a pull request into `main`. Never push to `main` directly. The owner merges.
5. Before opening the PR: `npm run lint`, `npm run typecheck`, `npm test` and
   `npm run e2e` all pass, and you have opened the changed screens with playwright-cli
   in both themes at 1440 px and 390 px wide with no console errors.

## Commits and pull requests

- Author: the repository owner's git identity, already configured. Do not change it.
- No `Co-Authored-By` trailer. No "Generated with" line. No AI wording.
- Message: short, lowercase, plain English, describing the change
  (`add tick store with frame batching`). No emojis, no em dashes.
- Each commit builds and passes tests on its own.

## Stack (fixed)

React 19 + TypeScript (strict) + Vite 8, react-router 8, KLineChart 10 for price
charts, Apache ECharts 6 for all other charts (import only the modules used), CSS
Modules plus the tokens in spec section 5, Geist and Geist Mono via the `geist`
package, lucide-react icons, @tanstack/react-virtual for long lists, `ws` (dev only)
for the mock engine, Vitest, Playwright. Package manager: npm.

Any other dependency needs a one-line reason in the PR description. Never use
TradingView libraries, a UI component kit, or Tailwind.

## Code

- Comments explain why, never what. No commented-out code, debug logs or TODOs.
- No placeholder screens in `main`. A milestone ships finished or not at all.
- Never invent data. A field the engine did not send renders as an em-dash glyph
  (U+2014) in the cell, never a guess.
- Never add anything that could place a real order or switch to live trading.
- Never store auth tokens in localStorage or sessionStorage.

## Docs

Only `README.md` and `docs/UI-SPEC.md`. Do not add other markdown files. If the
build proves the spec wrong, fix the spec in the same PR and say so.

## Machine notes

The owner's shell sets `NODE_TLS_REJECT_UNAUTHORIZED=0`. Run network commands with
`env -u NODE_TLS_REJECT_UNAUTHORIZED` so TLS stays verified.
