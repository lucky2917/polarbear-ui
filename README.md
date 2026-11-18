# polarbear-ui

The user-facing PolarBear trading platform. Phase 1 is a complete paper broker for
NSE equities: live prices, charts, market depth, orders, positions, holdings, funds
and news. The AI agent layer is built on top of it later.

PolarBear is three repositories:

| Repository | Role |
|---|---|
| polarbear-ui | This repository. The platform people use. |
| polarbear-engine | Low-latency backend: market data, news, paper venue, risk gates. The UI's only server. |
| polarbear-core | The AI brain. Trains offline and ships versioned model files to the engine. |

All trading is paper trading. No real broker order is ever placed from PolarBear.

## Status

Milestone M1 (shell) is built: tokens, fonts, both themes, TopBar, nav rail and
mobile tab bar, StatusBar, routes, sign-in and the mock engine's auth endpoints.
Milestone MP shows our models' outputs in shadow mode at `/predictions`: the Morning
Edge lists, alerts, the track record, and a per-stock analysis at `/predictions/:symbol`.
They come from the engine's core bridge (engine milestone EC), or from the mock, which
serves real core output labelled as mock.
Milestones M2 to M5 are built on the engine's stream and REST routes: the live Terminal
(watchlists, chart, order ticket with the engine's preview and risk limits, depth, and the
positions, orders, holdings and news dock), paper accounts, the Orders, Portfolio, Markets
and Symbol pages and the command palette. `/track-record` shows each product's record and how
fresh it is (UI-SPEC 7.10). `/strategies` is the Strategy Builder: write a trading
rule, describe an idea in English for core's research brain to write, or open a tested setup from
core's playbook, read it back in plain English and backtest it on NSE data with every Indian charge,
through the engine's strategy routes (UI-SPEC 7.11). `/research` is the Research Desk: ask about NSE stocks and get core's answer with
every figure checked against the data, its sources and charts, or its reason for declining
(UI-SPEC 7.12). `/agent` is the trading agent's journal: each session it ran on its paper
account, with its checks, every order and its outcome, what it left out and why, and the close
(UI-SPEC 7.13), one card per budget the agent trades at, each on its own paper account with its day live;
for now only its owner sees it, everyone sees it read-only when the engine makes the agents public, and
otherwise people see a "Coming soon" panel; its Mind view draws the agents' thinking as a live tree from core's steps.
`/predictions` scores today's Morning Edge live every 30 s and shows how the picks were made as a funnel. `/trades` is Trade
check: drop a broker's tradebook CSV and core reports what the trades made after standard Indian charges, with
plain findings, P&L by symbol and every round trip; the file is read in memory and not stored (UI-SPEC 7.14).
Every signed-in person accepts the day's disclaimer before any page, and its footer line sits under every
page (UI-SPEC 7.15).
A market pulse of the indices, breadth and session clock runs under the top bar on every page. The Terminal is the
cockpit: AI chips and smart lists in the watchlist, the chart's previous-session
levels, VWAP and core's next-hour range, a ticket that prices the round trip and shows the order's status, Trades and
Alerts with the day's loss budget in the dock, and the Ask PolarBear drawer, where the live log streams the research
engine's real steps (UI-SPEC 7.2a, 8a). Signed out, `/` is the public landing page: the charges calculator priced by the engine, the products playing
recorded examples, plans and straight answers (UI-SPEC 7.16). A first sign-in asks three skippable onboarding
questions and opens the chosen screen with a one-time tour of the shell (7.17, 7.18); with a phone check on, it
claims the free credits with a code first. The Research Desk, the strategy draft and backtest and Trade check stream
their real steps into the live log too. The balance opens a wallet with the plan, every credit change and the packs;
each button shows what it costs, a short balance or a Pro feature opens a calm plan sheet, and `/pricing` lays out
the plans (8b, 8c). Once the engine opens payments, plans and packs are bought through Razorpay Checkout, whose script
loads only when a buy button is pressed (8d). `/you` shows what PolarBear remembers about you (7.19). Four public guides, `/brokerage-calculator`,
`/paper-trading`, `/tradebook-analyzer` and `/backtesting`, are written for search, and every public page sets its own
title and canonical address; `public/robots.txt` and `public/sitemap.xml` list what crawlers may read (7.23). Polar, the AI's face, is
an SVG component in `src/components/Polar.tsx`.
Revision O of the spec grows the app from the landing's look: one palette whose accent follows the market clock, the
cockpit's chart showing the agent's orders with their reasons, Ask our AI under the chart, a live tape, Morning Edge
opening on the session's result with a board of cards, and the history as a heatmap of every session.
M6 (budgets and visual snapshots) remains.

## Development

Needs Node 24 or later (the mock engine runs as TypeScript directly).

```bash
npm install
npm run mock   # mock engine on 127.0.0.1:7400
npm run dev    # UI on localhost:5173, proxies /v0 to the mock
```

Sign in with `Continue as demo user`, who owns the platform on Pro, `Continue as a new user` to go through
onboarding, or `Look around as a guest`, a new free-plan user each time (`/v0/auth/dev?user=guest` is one fixed
guest who does not own it). Add `public=1` to a dev sign-in address to watch the agents as when the engine makes
them public. `MOCK_PORT` moves the mock off 7400 (point `VITE_ENGINE_URL` at it). The mock's sign-in takes test
hooks: `market=open` or `market=closed` for a synthetic market in the cockpit, `plan=free` or `plan=pro`,
`credits=N`, `brain=asleep`, `sms=1` for the phone trial (code `246810`), and `payments=1` (with `halted=1` for a
failed renewal) to open payments (for example `/v0/auth/dev?market=open&plan=free`). To use a local engine instead of the mock, set
`VITE_ENGINE_URL` (for example `http://127.0.0.1:7300`) before `npm run dev`.

Checks, all run in CI on every pull request: `npm run lint`, `npm run typecheck`,
`npm test`, `npm run build && npm run budget`, and `npm run e2e` (starts the mock and
the dev server itself).

Trading flows and latency run against a real engine (UI-SPEC D-14). Start polarbear-engine
in sim mode with local sign-in (its README), then `npm run e2e:engine`; latency results go
to `test-results/latency.json`.

## Working rules

- `main` holds only reviewed, working code. Every change arrives through a pull request.
- One branch per change, named `feat/...`, `fix/...` or `docs/...`.
- Every commit is a complete, meaningful step with a short plain message.
