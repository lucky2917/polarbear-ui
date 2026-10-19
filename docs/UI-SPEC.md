# PolarBear UI Specification

Document PB-UI-001, revision A, 2026-10-20. Owner: Gandreddi Ravi Sankar.

## 1. Purpose

This document defines the PolarBear web platform completely enough to build it
without further questions: what each screen shows, where, in what colors and type,
how it behaves, what data it consumes, and how it is verified.

## 2. Scope

In scope: every screen of the web platform, the design system, the data contract the
UI consumes from polarbear-engine (version v0), a mock engine for development and
tests, performance budgets, accessibility, and acceptance tests.

Out of scope: the engine, the brain, real-money trading of any kind, native mobile apps.

### 2.1 Fixed constraints

| ID | Constraint |
|---|---|
| C-1 | All trading is paper trading. The UI shall show a `PAPER` badge on every authenticated screen and shall contain no control that places a real order or enables live trading. The brain trades these paper accounts on its own; the person supervises and can halt it at any moment. |
| C-2 | The UI shall never invent or estimate data. Missing fields render as an em-dash (U+2014). Arithmetic on engine values is allowed (P&L from quantity, average price and LTP; percentages; totals; weights; hit or miss marks; agreement counts). Charges, margin, gate results, forecasts and calibration come only from the engine. |
| C-3 | Stale data shall look stale (section 9). The UI never presents old prices as live. |
| C-4 | Forecasts are shown as ranges with their calibration status, never as a single target price, and always labelled "Forecast, not advice". |
| C-5 | Any brain or research text shown to the user carries its source quotes. A claim without a source is not displayed. |
| C-6 | Auth tokens live only in httpOnly cookies set by the engine. |

## 3. Design intent

The brain is the trader. It reads the market, decides, and places and manages paper
trades for every account on autopilot. The person supervises: they see every decision
and its reasons as it happens, can switch an account to Advise or Off, can trade by
hand, and can halt the brain instantly. The UI is mission control for an autonomous
trader, not a manual order screen.

PolarBear looks like the instrument panel of a polar research station: dark,
precise, quiet. Color is never decoration. It carries exactly four meanings:

- green and red: price up and price down, profit and loss;
- amber: warnings, staleness, and the PAPER badge;
- the aurora gradient (cyan to violet): the AI speaking. Forecast cones, model chips,
  brain panels, watcher fires. Nowhere else.

Everything else is ice-white type on polar-night surfaces separated by hairlines.
Panels butt against each other with 1 px lines, no gutters, no drop shadows, no cards
floating on backgrounds. The single expressive moment outside the AI is the aurora
band on the sign-in screen.

## 4. Platform

| Item | Value |
|---|---|
| Browsers | Latest two versions of Chrome, Edge, Safari, Firefox |
| Primary viewport | Desktop 1440 x 900 and up |
| Supported widths | 1280 and up (desktop), 768 to 1279 (tablet), 360 to 767 (mobile) |
| Default theme | Dark ("Polar Night"); light ("Polar Day") selectable; "System" follows the OS |
| Locale | English, India. Times in IST, 24-hour. Indian digit grouping |

## 5. Visual system

### 5.1 Color tokens

Define every token on `:root` (dark is the default). Light values apply under
`[data-theme="light"]`, and under `@media (prefers-color-scheme: light)` when the
theme setting is "System". Components use tokens only, never literal colors.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#06090F` | `#F4F7FB` | App background |
| `--surface-1` | `#0B1018` | `#FFFFFF` | Panels |
| `--surface-2` | `#111824` | `#F8FAFD` | Panel headers, table header rows |
| `--surface-3` | `#18212F` | `#EEF2F8` | Hover, selected row, inputs |
| `--line` | `#1D2738` | `#DFE5EE` | Hairlines between panels and rows |
| `--line-strong` | `#2A3649` | `#C9D2DF` | Input borders, dividers that must read |
| `--text` | `#E6EDF7` | `#0A1220` | Primary text and numbers |
| `--text-muted` | `#93A1B5` | `#4F5D72` | Labels, secondary text |
| `--text-dim` | `#5C6A7F` | `#7D8A9D` | Disabled, stale values, axis text |
| `--up` | `#22C98A` | `#0B9D66` | Price up, profit, Buy |
| `--up-weak` | `rgba(34,201,138,.14)` | `rgba(11,157,102,.12)` | Up flash, Buy hover |
| `--down` | `#FF5468` | `#D7263D` | Price down, loss, Sell, errors |
| `--down-weak` | `rgba(255,84,104,.14)` | `rgba(215,38,61,.10)` | Down flash, Sell hover |
| `--warn` | `#F2B544` | `#B7791F` | Stale, reconnecting, PAPER badge |
| `--aurora-a` | `#4FE3E0` | `#0FB5B2` | AI gradient start, focus ring |
| `--aurora-b` | `#9B8CFF` | `#6B5BE6` | AI gradient end |
| `--aurora` | `linear-gradient(90deg, var(--aurora-a), var(--aurora-b))` | same | AI accents |

Up and down are never conveyed by color alone: values carry a sign (`+1.24%`,
`-0.80%`) and change cells carry a triangle glyph (U+25B2 up, U+25BC down).

### 5.2 Typography

| Role | Face | Size / line height | Weight |
|---|---|---|---|
| Wordmark | Geist | 14 / 20, uppercase, letter-spacing 0.32em | 600 |
| Page title | Geist | 20 / 28 | 600 |
| Panel title | Geist | 12 / 16, uppercase, letter-spacing 0.08em | 500 |
| Body | Geist | 13 / 20 | 400 |
| Label | Geist | 12 / 16 | 400, `--text-muted` |
| Table cell text | Geist | 13 / 20 | 400 |
| Numbers (all) | Geist Mono | as the surrounding role | 400; 500 for LTP |
| Hero price (chart header) | Geist Mono | 28 / 32 | 500 |
| Big metric (Pulse, Portfolio) | Geist Mono | 40 / 44 | 500 |

All numbers use `font-variant-numeric: tabular-nums`. Numbers right-align in tables.
Headings use `text-wrap: balance`.

### 5.3 Spacing, radius, elevation

- Spacing scale: 4, 8, 12, 16, 24, 32, 48 px. Use `gap` on flex and grid containers.
- Radius: 4 px controls, 6 px popovers and modals, 0 on docked panels.
- Elevation: none on docked panels. Popovers, menus and modals use
  `0 12px 32px rgba(0,0,0,.45)` (dark) or `0 12px 32px rgba(10,18,32,.14)` (light)
  and a 1 px `--line-strong` border.
- Row height: 32 px (comfortable, default) or 28 px (compact, user setting).
- Focus: 2 px `--aurora-a` outline, 2 px offset, on every focusable element.

### 5.4 Number and time formats

| Value | Format | Example |
|---|---|---|
| Price | `en-IN`, 2 decimals, no symbol in tables | `2,934.50` |
| Money | `en-IN`, `₹`, 2 decimals | `₹1,23,456.78` |
| Money, compact (>= 1 lakh) | Lakh `L` or crore `Cr`, 2 decimals | `₹12.40 L`, `₹1.24 Cr` |
| Change | sign, 2 decimals | `+12.35` |
| Percent | sign, 2 decimals, `%` | `-0.80%` |
| Volume | `en-IN` integer; compact above 1 lakh | `45,210`, `1.84 Cr` |
| Time | IST, `HH:mm:ss` | `10:42:15` |
| Date | `DD MMM YYYY` | `20 Oct 2026` |
| Latency | `ns`, `µs` or `ms` with 1 decimal, unit chosen so the number is 1 to 999 | `3.2 µs` |

The engine sends prices and money as integer paise. Convert at render time only.

### 5.5 Iconography and brand

- Icons: lucide-react, 1.5 px stroke, 16 px in tables and controls, 20 px in the nav rail.
- Brand: the wordmark `POLARBEAR` set per 5.2. No logo glyph in revision A.
  Favicon: the letters `PB` in Geist 600 on `--bg`.

### 5.6 Motion

| Event | Treatment | Duration |
|---|---|---|
| Price tick in a table row | Row background flashes `--up-weak` or `--down-weak`, fades to none | 450 ms ease-out; at most one flash per row per 250 ms |
| Hero price change | Changed digits roll vertically | 180 ms |
| New forecast | Cone fades in; brain card border shows the aurora gradient once | 300 ms; 1200 ms |
| Watcher fires | Tile ring pulses with the aurora gradient | 900 ms |
| Panels, routes, menus | No transition; appear instantly | 0 |

With `prefers-reduced-motion: reduce`: no flashes, rolls, pulses or the sign-in
animation. A tick instead sets a 2 px left border on the row in `--up` or `--down`
for 450 ms.

## 6. Layout

### 6.1 Desktop shell (1280 px and wider)

```
+--------------------------------------------------------------------------------------+
| TopBar 48                                                                            |
+------+-------------------------------------------------------------------------------+
| Nav  | Page area                                                                     |
| rail |                                                                               |
| 56   |                                                                               |
|      |                                                                               |
+------+-------------------------------------------------------------------------------+
| StatusBar 24                                                                         |
+--------------------------------------------------------------------------------------+
```

TopBar, left to right:
1. Wordmark.
2. Account switcher: the selected paper account's name and starting capital
   (`Swing · ₹10 L`) with an autopilot dot (aurora Auto, amber Advise, dim Off). Its
   menu lists every account with equity and today's P&L, then `New account`
   (modal: name; starting capital from presets ₹1 L, ₹5 L, ₹10 L, ₹50 L, ₹1 Cr;
   risk profile from `GET /v0/profiles`; autopilot mode). The engine caps the number
   of accounts and returns an error the UI shows inline.
3. `PAPER` badge: amber 1 px border, amber text, 11 px uppercase.
4. Index strip: NIFTY 50, NIFTY BANK, SENSEX, INDIA VIX. Each: name (label), value
   (mono), percent change (signed, colored). Clicking opens that index's symbol page.
5. Spacer.
6. Search field, 280 px, placeholder "Search symbols  /". Opens the command palette.
7. Market session pill: `Pre-open` (amber dot), `Open` (green dot), `Closed`
   (dim dot), `Holiday` (dim dot). Value from the engine, never from the browser clock.
8. Feed pill: dot plus round-trip latency to the engine, for example `Live 12 ms`.
   States per section 9.
9. Engine pill: `3.2 µs`, the engine's p99 tick-to-decision over the last minute,
   aurora text. Clicking opens Pulse.
10. Halt control: `Halt brain` (red outline button) whenever any account is on Auto
    or Advise; `Resume brain` (aurora outline) while halted. Both need one confirm
    click in a popover. Halting stops new brain orders on every account at once; open
    positions keep their stops and targets.
11. IST clock, `HH:mm:ss`, mono.
12. User menu: initials avatar; menu has Theme (Dark, Light, System), Density
    (Comfortable, Compact), Keyboard shortcuts, Sign out.

While the brain is halted, a 32 px amber banner sits under the TopBar on every screen:
`Brain halted at 10:42:15. No new brain orders. Open positions keep their stops.` and a
`Resume` button.

Nav rail, top to bottom (icon plus tooltip; active item shows a 2 px aurora bar on its
left edge): Terminal, Journal, Markets, Brain, Portfolio, Watchers, Pulse.

StatusBar, mono 11 px, `--text-dim`, left to right: engine build version, brain model
set version, feed sources with their state dots (Fyers, Angel One, NSE news), message
rate (`5,120 msg/s`), and at the far right the current user's paper account id.

### 6.2 Tablet (768 to 1279 px)

The nav rail stays. On Terminal the watchlist becomes a drawer opened from a button in
the chart header, and the right rail becomes two more tabs (`Autopilot`, `Brain`) in
the bottom dock.

### 6.3 Mobile (360 to 767 px)

TopBar becomes 48 px with wordmark, account switcher (name only), PAPER badge, feed
dot, a halt icon button (red, shown under the same rule as desktop) and a search icon.
The index strip becomes a horizontally scrolling row under it (32 px). The nav rail
becomes a bottom tab bar (56 px): Terminal, Journal, Markets, Portfolio, More (More
holds Brain, Watchers and Pulse). Terminal shows the Autopilot panel above the
watchlist, full width; tapping a row opens the symbol view with the chart (60%
height), the brain card, and a sticky footer with `Buy` and `Sell` buttons that open
the order ticket as a bottom sheet.

No page may scroll horizontally at any width. Wide tables scroll inside their panel.

## 7. Screens

Routes: `/signin`, `/` (Terminal), `/journal`, `/markets`, `/symbol/:symbol`,
`/brain`, `/portfolio`, `/watchers`, `/pulse`. All routes except `/signin` require a
session.

### 7.1 Sign in (`/signin`)

Full-screen `--bg`. A slow aurora band drifts across the upper third: a canvas
drawing two soft gradient ribbons in `--aurora-a` and `--aurora-b` at 25% opacity,
30 fps cap, static when reduced motion is set. Centered column, 360 px:

- wordmark at 20 px;
- line "Paper trading for NSE, with a brain you can audit." in `--text-muted`;
- `Continue with Google` button (secondary style, Google "G" mark);
- under it, 11 px dim: "PolarBear is a paper trading platform. No real orders are placed.".

Sign-in is Google OAuth run entirely by the engine: the button navigates to
`/v0/auth/google/start`; the engine completes the flow, sets the session cookie and
redirects to `/` (or to `/signin?error=<code>`, shown inline under the button).
PolarBear is invite-only: the engine admits only Google accounts on its allowlist, and
`error=not_invited` shows "PolarBear is invite-only right now." The first sign-in
creates the user and their first paper account. In development and tests only,
the mock adds a `Continue as demo user` button that signs in without Google.

### 7.2 Terminal (`/`)

```
+------------------+-----------------------------------------+---------------------+
| Watchlist  296   | Chart header 56                         | Autopilot panel     |
|                  +-----------------------------------------+ 344                 |
|                  |                                         |                     |
|                  | Chart (KLineChart)                      +---------------------+
|                  |                                         | Brain card          |
|                  |                                         |                     |
+------------------+-----------------------------------------+---------------------+
| Dock 264 (drag handle on top edge; height 160 to 480, remembered per user)       |
| Tabs: Decisions | Positions | Orders | Watchers | News                          |
+----------------------------------------------------------------------------------+
```

The selected symbol is shared by the chart, ticket and brain card, and is kept in the
URL query (`/?s=RELIANCE`) so a reload restores it. Positions, orders, decisions and
the autopilot panel always show the account selected in the TopBar.

**Autopilot panel.** Panel title "Autopilot" with the account name. A three-way
segmented control `Off / Advise / Auto` (Auto selected fills with the aurora
gradient); changing it needs a confirm popover that states what changes ("The brain
will place and manage trades on Swing by itself."). Below, in mono: decisions today,
trades today, brain P&L today (colored), win rate today. Then the latest decision as
one line (time, action verb, symbol, quantity, price) with its one-line reason, and a
link "Open journal". At the bottom, a secondary button `Trade manually` that opens the
order ticket. When halted, the panel shows the halt banner text instead of the
segmented control, with `Resume`.

**Watchlist.** Header: list tabs (up to 10 lists, renamable, `+` to add), then a
filter field. Rows: symbol (13 px, `--text`) with company name below (11 px,
`--text-muted`), a 56 x 20 px intraday sparkline (canvas, line in `--up` or `--down` by
day change, no axes), LTP (mono), change percent (signed, colored, triangle). A 6 px
aurora dot left of the symbol when one of the user's watchers fired on it in the last
5 minutes. Selected row: `--surface-3` background and 2 px aurora left border. Up to
50 symbols per list. Drag to reorder. Right-click or `...` menu: Remove, Move to list,
Open symbol page. Empty list: "Add symbols with / or the search box."

**Chart header.** Symbol and company name; hero LTP; change and percent; the hovered
candle's O H L C V in mono labels; interval switch (`1m 5m 15m 1h 1D 1W`, keys 1 to
6); Indicators menu; Drawing tools menu; `Forecast` toggle (key F, aurora when on).

**Chart.** KLineChart styled from tokens: background `--surface-1`, grid `--line`
at 50% opacity, candles up `--up` and down `--down` (filled bodies), wicks the same
color, crosshair `--text-muted` dashed, axis text 11 px mono `--text-dim`, last-price
line dashed in the candle color with a label. Volume pane at the bottom (20% height).
Indicators offered: EMA (configurable periods, default 20 and 50), VWAP, Bollinger
Bands, RSI, MACD, Volume. Drawing tools: trend line, horizontal line, ray, rectangle,
Fibonacci retracement. Drawings and indicator choices persist per user per symbol
through the engine (`PUT /v0/layouts/:symbol`).

Forecast overlay (when on and a forecast exists for the chart's interval): starting
at the last candle, a band from q10 to q90 filled with the aurora gradient at 18%
opacity, an inner band q30 to q70 at 30% opacity, and the median as a 1.5 px dashed
line in `--aurora-a`. A small label at the band's right end: model set name, horizon,
and "as of HH:mm". When no forecast exists for this interval, the toggle is disabled
with tooltip "No forecast for this interval".

Trade markers: each paper fill on this symbol draws a small triangle at its time and
price (up triangle `--up` below the candle for buys, down triangle `--down` above
for sells). Hover shows quantity, price and order id.

**Order ticket.** For manual trades by the person. It opens as a 344 px slide-over
covering the right rail (from `Trade manually`, or keys B and S) and closes with Esc
or its close button. Orders placed here are tagged `You`. Buy and Sell segmented
control at the top (selected Buy fills `--up`, selected Sell fills `--down`, text
`--bg`). Fields:

| Field | Control | Rules |
|---|---|---|
| Product | Segmented: Intraday, Delivery | Intraday positions are squared off by the engine near session close |
| Order type | Segmented: Market, Limit, SL, SL-M | |
| Quantity | Number input with steppers | Integer, at least 1 |
| Price | Number input | Limit and SL only; step from the symbol's tick size |
| Trigger | Number input | SL and SL-M only |
| Validity | Segmented: Day, IOC | |
| Stop loss | Number input, optional | Opening orders only; the engine exits the position when touched |
| Target | Number input, optional | Opening orders only; the engine exits the position when touched |

Stop and target can be changed later from the Positions tab (`Modify` on the row,
`PATCH /v0/positions/:symbol`).

Below the fields, from `POST /v0/orders/preview` (debounced 150 ms on change):
estimated value, charges total with a disclosure that expands the breakdown (brokerage,
STT, exchange fee, GST, SEBI fee, stamp duty), margin required, and available paper
cash. Then the risk gate list: each gate the engine evaluated, with name, limit,
value after this order, and a pass (green check) or block (red cross) icon. If any
gate blocks, the submit button is disabled and the blocking gate's reason shows under
it.

Submit button, full width, 40 px: `Buy 25 RELIANCE · ₹73,362.50` on `--up`, or
the Sell equivalent on `--down`. On submit: button shows a spinner; on acceptance a
toast "Order placed" with the order id; the dock switches to Orders. Keys: B and S
open the ticket on Buy or Sell with focus on Quantity; Enter submits when valid;
Esc clears.

**Brain card.** Panel title "Brain" with an aurora 1 px top border. It shows the
selected symbol's forecast for the chart's current interval, or the `1d` forecast when
none exists for that interval, and describes the forecast's final step (10.4):

- Consensus line: direction and probability, for example `Up 58% over 5 days`, the
  probability in aurora text. Under it the expected range `-1.9% to +3.1%` (q10 to
  q90).
- One row per model in the active model set (two or three rows): model name, its median
  return (signed, colored), a 120 px range bar showing q10 to q90 against a shared
  scale with a tick at the median, and an agreement dot (filled when it agrees with
  the consensus direction).
- Confirmation line: "Confirmed by <model>" with a check, or "Not confirmed" in dim
  text, from the engine's `confirmed` field.
- Calibration pill: `Calibrating 112 / 500 outcomes` (amber) or `Calibrated` (aurora
  outline). Never "Calibrated" unless the engine says so.
- Footer: "Forecast, not advice. As of 10:40:00." and a link "Open in Brain".
- No forecast: "No forecast for RELIANCE yet." Never an empty card.

**Dock tabs.**

Decisions (default tab): the selected account's brain decisions, newest first, max 500
kept: time, action verb (`Bought` green, `Sold` red, `Skipped` dim, `Adjusted` amber),
symbol, quantity and price, status chip, one-line reason. Clicking a row opens that
entry in the Journal. In Advise mode, proposals appear pinned at the top with
`Approve` (aurora) and `Reject` (ghost) buttons and a countdown to their expiry;
approving sends `POST /v0/decisions/:id/approve` and the resulting order follows.

Positions: By (chip `You`, `Brain`, or `Watcher`), Symbol, Product, Qty, Avg price,
LTP, P&L (money, colored), P&L %, Day P&L, Stop, Target, a `Modify` button (edits stop and target) and an `Exit` button (sends a
market order for the full quantity after a confirm popover). A totals row is pinned at
the bottom. P&L is recomputed from each new LTP between position messages; the next
position message from the engine is authoritative.

Orders: Time, By (chip `You`, `Brain`, or `Watcher`; a brain order's chip links to
its decision), Symbol, Side (colored text), Type, Qty (filled / total), Price,
Trigger, Status pill, and actions `Modify` and `Cancel` for open orders. Status pills:
Working (amber outline), Partially filled (amber), Filled (green), Cancelled (dim),
Rejected (red, with the reason in a tooltip).

Watchers: newest first, max 500 kept: time, watcher name, symbol, message (for
example "Broke above 2,940.00 on 3.1x average volume"). Clicking a row selects the
symbol.

News: newest first, max 500 kept: time, symbol, category, headline, stance chip
(Positive green outline, Negative red outline, Neutral dim outline, Unclear dim
dashed). Hovering a stance chip shows the quoted evidence line and its source.
Clicking the headline opens the source document in a new tab.

### 7.3 Journal (`/journal`)

The brain's mind, live. A calm, continuous stream of every decision the brain makes,
the place to watch it work.

Layout: a centered column, 760 px wide, newest entry on top; at 1280 px and wider a
280 px "Today" panel on the right (decisions, trades, win rate, brain P&L, per
account). Filters above the stream: account (default: selected account; `All` allowed),
action, symbol. Entries load 50 at a time as the user scrolls (cursor from
`GET /v0/decisions`).

Entry, separated from the next by a hairline:
- line 1: time (mono, `--text-dim`), account chip, action verb colored as in the
  Decisions tab, symbol, quantity and price, status chip (`Proposed` amber outline,
  `Executed` green, `Blocked` red, `Rejected` dim, `Expired` dim, `Skipped` dim);
- line 2: the one-line summary in `--text`;
- `Why` disclosure, collapsed by default, expanding to: the forecast it used (a
  RangeBar with q10, median and q90, model set, as-of time, linked to the symbol
  page), the reasons (each with numbered source markers, per C-5), the risk gates
  evaluated (name, limit, value, pass or block), and the orders it produced (ids,
  linked);
- `Outcome`, added when the trade closes: realised P&L (colored), held time, and exit
  reason (target, stop, brain exit, square-off, manual).

A new entry fades in at the top over 300 ms; if the user has scrolled down, a
`3 new decisions` pill appears instead and scrolls to the top on click. With
reduced motion, entries appear without fading.

### 7.4 Markets (`/markets`)

```
+---------------------------------------------+------------------------------------+
| Index cards (NIFTY 50, NIFTY BANK, SENSEX,  | Breadth                            |
| INDIA VIX): value, change, intraday line    | advances / declines / unchanged    |
+---------------------------------------------+ bar; 52-week highs and lows counts  |
| Sector heatmap (ECharts treemap)            +------------------------------------+
| tile area = traded value today              | Top gainers                        |
| tile color = percent change, diverging      +------------------------------------+
| scale --down .. --surface-3 .. --up,        | Top losers                         |
| clamped at +/-4%                            +------------------------------------+
| click a sector to zoom into its stocks      | Most active by value               |
+---------------------------------------------+------------------------------------+
```

Treemap labels: sector or symbol in 12 px, percent in mono 12 px. Tiles smaller than
48 x 28 px hide labels. Tables show 10 rows each: symbol, LTP, change percent, value.
Every block shows only engine data; a block whose data is missing shows its empty state.

### 7.5 Symbol (`/symbol/:symbol`)

Header as the chart header, plus `Add to watchlist` and `Trade` buttons. Body, two
columns (left 2/3, right 1/3):

- Left: the chart (same component as Terminal, 520 px tall), then Announcements for
  this symbol (same row format as the News tab), then Past forecasts: a table of the
  last 30 forecasts with as-of time, horizon, predicted range, realised return, and a
  hit or miss mark (realised inside q10 to q90 counts as inside range; sign match
  counts as direction hit). A summary line above it: direction hits x of y, inside
  range x of y.
- Right: Key stats grid (2 columns): open, high, low, previous close, 52-week high,
  52-week low, volume, 20-day average volume, delivery percent, upper and lower
  circuit, market cap when supplied. Then the forecast fan chart (ECharts): quantile
  bands for every horizon the engine supplies (for example 1, 5 and 20 days) in the
  aurora gradient. Then the latest Research desk debate for this symbol (format in 7.6).

### 7.6 Brain (`/brain`)

Top: Model scoreboard, one card per model in the model set (two or three), side by
side. Each card: model name and version; role chip (`Primary`, `Challenger`, or
`Confirmation`, aurora outline); status (`Active`, `Shadow`, `Retired`); four metrics
over a switchable window (20 or 60 trading days): direction hit rate, rank IC, range
coverage (target 80%), volatility IC; each with a 120 x 24 sparkline of its daily
value. Values the engine marks as insufficient sample show the missing-value glyph (C-2) with tooltip
"Needs N more outcomes".

Middle left: Today's signals table: symbol, horizon, direction, probability, expected
range, models agreeing (`2/3`), confirmed (check or dash). Sortable by every column.
Default sort: probability descending. Clicking a row opens the symbol page.

Middle right: Calibration chart (ECharts): predicted probability bins on x, realised
frequency on y, the diagonal as a dashed `--text-dim` line, points sized by sample
count, in `--aurora-a`. When fewer outcomes exist than the engine's threshold, the
chart is replaced by the text "Calibration needs 500 outcomes. Have 112." and a
progress bar.

Bottom: Research desk. One card per debate today, newest first. Card: symbol, as-of
time, verdict chip (Bullish, Bearish, Neutral), then two columns, Bull case and Bear
case, each a list of points. Every point ends with numbered source markers; hovering a
marker shows the exact quoted line and its document; clicking opens the source.
Points without sources are not rendered (C-5). Footer: model used and "Generated
before market open from NSE filings and price data."

### 7.7 Portfolio (`/portfolio`)

Top: Accounts comparison, one row per paper account, so parallel accounts with
different budgets and profiles can be compared at a glance: name, profile, autopilot
mode, starting capital, equity, total P&L %, max drawdown, trades, win rate, and a
60 x 20 equity sparkline. Clicking a row selects that account for the rest of the
page and the TopBar.

Then a row of six metric tiles for the selected account: Equity, Cash, Day P&L, Total
P&L, Exposure (percent of equity), Max drawdown. Big metric type (5.2); P&L colored
and signed.

Then: Equity curve (ECharts area, 320 px tall): portfolio equity as `--text` line
with a 10% fill, NIFTY 50 rebased to the same start as a `--text-dim` line, range
switch 1W, 1M, 3M, 1Y, All. Beside it: Allocation by sector as a horizontal bar list
(sector, percent of equity, bar).

Then: Holdings table (Positions columns plus Sector and Weight), Risk gates panel
(each gate: name, limit, current value, a usage bar, state chip OK, Near (over 80%),
Blocked), and Trade history (paginated, 50 per page: time, symbol, side, qty, price,
charges, realised P&L).

### 7.8 Watchers (`/watchers`)

The swarm view. Header line in big metric type: `1,248 watchers` and `3.1 M checks/s`
from the engine, aurora text for the counts. A `New watcher` button.

Left (2/3): grid of watcher tiles, 168 x 96 px, filterable by type, scope and state.
Tile: type icon and name, scope (symbol, watchlist name, or "Portfolio"), state chip
(Idle dim, Armed amber outline, Fired aurora), fires today, last fire time. A fire
pulses the tile ring (5.6). Clicking a tile opens a side panel with its parameters,
an enable switch, Delete, and its recent events.

Right (1/3): the live event stream (same rows as the Watchers dock tab).

New watcher modal: type select (list from `GET /v0/watchers/types`, each with a
one-line description), scope picker, the type's parameters rendered from the
engine-supplied field schema (number, percent, price, duration, enum), and `Create`.

### 7.9 Pulse (`/pulse`)

The engine's speed, measured and shown. Top row of big metrics, each with a caption:

| Metric | Caption |
|---|---|
| Tick to decision p50 | "inside the engine" |
| Tick to decision p99 | "inside the engine" |
| Feed lag p50 | "exchange time to engine receipt" |
| Engine to screen p50 | "engine publish to this browser" |
| Messages per second | "into this browser" |
| Symbols live | "streaming now" |

Below: Latency histogram (ECharts bar, log-scale x axis in ns, from the engine's
histogram buckets) for tick to decision, with p50 and p99 markers; a 15-minute
timeline of p50 and p99 (lines, `--aurora-a` and `--aurora-b`); a feed table (source,
state, last message age, messages per second, reconnects today).

One line of fine print under the top row, `--text-dim`: "Engine time is measured on
every tick. Network time from the broker is shown separately and is outside
PolarBear's control."

### 7.10 Command palette

Opened by `/` or Ctrl+K (Cmd+K on macOS). 560 px wide, centered, top at 20% of the
viewport. Sections: Symbols (from `GET /v0/symbols?q=`, debounced 100 ms, showing
symbol, name, LTP, change), Pages, Actions (Buy selected, Sell selected, Toggle
forecast, Switch theme). Arrow keys move, Enter runs, Esc closes.

### 7.11 Keyboard shortcuts

| Keys | Action |
|---|---|
| `/` or Ctrl/Cmd+K | Command palette |
| B / S | Order ticket on Buy / Sell for the selected symbol |
| Esc | Close the topmost popover, modal or palette |
| Up / Down, Enter | Move and select in the watchlist |
| 1 to 6 | Chart interval |
| F | Toggle forecast overlay |
| G then T, J, M, B, P, W, U | Go to Terminal, Journal, Markets, Brain, Portfolio, Watchers, Pulse |
| Shift+H | Halt or resume the brain (opens the confirm popover) |
| ? | Shortcut help overlay |

Shortcuts are disabled while typing in an input.

## 8. Components

Build these once, in `src/components`, and reuse them everywhere: Button (variants
buy, sell, secondary, ghost, danger; sizes 28, 32, 40 px), Segmented, NumberInput
(steppers, tick-size stepping, paise-safe), TextInput, Select, Tabs, Table (sticky
header, sortable columns, right-aligned numeric columns, virtualised above 100 rows),
Pill, Chip, Tooltip, Popover, Modal, SlideOver, BottomSheet (mobile), Toast (bottom right,
4 s, max 3 stacked), Sparkline (canvas), RangeBar, MetricTile, Skeleton, EmptyState,
ErrorState, Kbd.

## 9. States

### 9.1 Connection

| State | Condition | Feed pill | Prices |
|---|---|---|---|
| Live | Socket open and a message within 3 s while the market is open | Green dot, `Live 12 ms` | Normal |
| Quiet | Socket open, market closed | Dim dot, `Closed` | Normal; last close values |
| Stale | Socket open, no tick for a symbol for 10 s while open | Amber dot, `Stale` when over 20% of subscribed symbols are stale | That symbol's LTP in `--text-dim` with a small `stale` tag |
| Reconnecting | Socket closed, retrying | Pulsing amber dot, `Reconnecting` | All prices `--text-dim` |
| Down | 5 failed retries | Red dot, `Engine unreachable` and a `Retry` button | All prices `--text-dim`; trading controls disabled |

Reconnect backoff: 0.5, 1, 2, 4, 8 s, then every 8 s. On reconnect the client
re-subscribes and requests a snapshot before applying new ticks.

### 9.2 Panel states

Every panel defines four states: loading (Skeleton bars in `--surface-3`, no
shimmer under reduced motion), empty (one line of guidance, no illustration), error
(one line saying what failed and a `Retry` button), and ready.

## 10. Data contract (v0)

The UI owns this v0 contract until polarbear-engine publishes the authoritative
schema; then the UI conforms to the engine's. All types live in
`src/data/contract.ts` and nowhere else.

### 10.1 Transport

- Same origin in every environment. In production the engine serves the built UI at
  `/` and the API at `/v0`; in development Vite proxies `/v0` (HTTP and WebSocket) to
  the mock engine or a local engine, whose address comes from `VITE_ENGINE_URL`. The
  browser therefore only ever calls relative `/v0/...` paths, so no CORS is needed.
- REST: `/v0/...`, JSON. Session by an httpOnly, `SameSite=Lax` cookie.
- Mutating requests (POST, PUT, PATCH, DELETE) send header `X-PB-CSRF` with the value
  of the readable `pb_csrf` cookie; the engine rejects them otherwise.
- Stream: one WebSocket at `/v0/stream`, authenticated by the same session cookie.
  JSON text frames in v0 (the engine may move to binary later behind the same
  TypeScript types).
- Money and prices: integer paise. Timestamps: integer milliseconds since epoch, UTC.
  Latencies: integer nanoseconds.

### 10.2 Client to engine (stream)

```ts
{ op: "subscribe", topics: Topic[] }
{ op: "unsubscribe", topics: Topic[] }
{ op: "snapshot", topics: Topic[] }
{ op: "ping", t: number }
type Topic =
  | `quote:${string}` | `candles:${string}:${Interval}` | `forecast:${string}`
  | "indices" | "orders" | "positions" | "accounts" | "decisions" | "brain"
  | "news" | "watchers" | "pulse" | "feeds" | "session";
// orders, positions and decisions carry every account the user owns; the UI filters
// by the selected account.
type Interval = "1m" | "5m" | "15m" | "1h" | "1d" | "1w";
```

### 10.3 Engine to client (stream)

```ts
type Msg =
  | { type: "pong"; t: number; serverT: number }
  | { type: "quote"; symbol: string; ltp: number; open: number; high: number; low: number;
      prevClose: number; volume: number; bid?: number; ask?: number;
      upperCircuit?: number; lowerCircuit?: number; exchT: number; engineT: number }
  | { type: "candle"; symbol: string; interval: Interval; t: number; o: number; h: number;
      l: number; c: number; v: number; final: boolean }
  | { type: "forecast"; symbol: string; asOf: number; interval: Interval; horizonSteps: number;
      basePrice: number;                   // close of the bar at asOf, paise
      quantiles: number[];                 // levels, e.g. [0.1, 0.2, ..., 0.9]
      models: { name: string; version: string; role: "primary" | "challenger" | "confirmation";
                direction: "up" | "down" | "flat";
                returns: number[][] }[];   // [quantile][step], fractional returns vs basePrice
      consensus: { direction: "up" | "down" | "flat"; probability: number; returns: number[][] };
      confirmed: boolean; confirmedBy?: string;
      calibration: { status: "calibrating" | "calibrated"; outcomes: number; needed: number } }
  | { type: "order"; order: Order }
  | { type: "position"; position: Position }
  | { type: "account"; account: Account }
  | { type: "decision"; decision: Decision }
  | { type: "brain"; halted: boolean; changedT: number }
  | { type: "news"; item: NewsItem }
  | { type: "watcher"; event: WatcherEvent }
  | { type: "pulse"; pulse: Pulse }
  | { type: "feed"; feed: FeedStatus }
  | { type: "session"; phase: "preopen" | "open" | "closed" | "holiday"; nextChange: number }
  | { type: "snapshot"; topics: Topic[]; items: Msg[] }
  | { type: "error"; code: string; message: string };
```

Forecast semantics. There is one forecast per symbol per interval; a newer one
replaces the older. Step `k` is `k` bars of `interval` after `asOf`, so the `1d`
forecast with `horizonSteps: 20` carries the 1, 5 and 20 day horizons the fan chart
draws. Returns are fractions relative to `basePrice`. `direction` and `probability`
(for the consensus and each model) describe the final step only; the engine decides
them, including `flat`. A model agrees with the consensus when their `direction`
values are equal.

### 10.4 Entities

```ts
type Source = "user" | "brain" | "watcher";
type Order = { id: string; accountId: string; source: Source; decisionId?: string;
  symbol: string; side: "buy" | "sell"; product: "intraday" | "delivery";
  kind: "market" | "limit" | "sl" | "sl-m"; qty: number; filledQty: number; price?: number;
  trigger?: number; avgFillPrice?: number; validity: "day" | "ioc";
  status: "working" | "partial" | "filled" | "cancelled" | "rejected"; reason?: string;
  createdT: number; updatedT: number };
type Position = { accountId: string; openedBy: Source; decisionId?: string; symbol: string;
  product: "intraday" | "delivery"; qty: number; avgPrice: number; ltp: number; pnl: number;
  dayPnl: number; stop?: number; target?: number; sector?: string };
type Account = { id: string; name: string; profile: string; startingCapital: number;
  autopilot: "off" | "advise" | "auto"; equity: number; cash: number; dayPnl: number;
  totalPnl: number; exposurePct: number; maxDrawdownPct: number; tradesTotal: number;
  winRatePct?: number };
type Decision = { id: string; accountId: string; t: number; symbol: string;
  action: "enter" | "exit" | "adjust" | "skip"; side?: "buy" | "sell"; qty?: number; price?: number;
  status: "proposed" | "executed" | "blocked" | "rejected" | "expired" | "skipped";
  expiresT?: number;                       // proposals in Advise mode
  summary: string;
  reasons: { text: string; sources: { kind: "forecast" | "gate" | "news" | "price";
                                      ref: string; quote?: string; url?: string }[] }[];
  forecast?: { interval: Interval; asOf: number; q10: number; median: number; q90: number;
               modelSet: string };
  gates: { name: string; limit: string; value: string; pass: boolean }[];
  orderIds: string[];
  outcome?: { realisedPnl: number; heldMs: number; closedT: number;
              exitReason: "target" | "stop" | "brain" | "squareoff" | "manual" } };
type NewsItem = { id: string; symbol: string; t: number; category: string; headline: string;
  url: string; stance?: "positive" | "negative" | "neutral" | "unclear";
  evidence?: { quote: string; source: string } };
type WatcherEvent = { id: string; watcherId: string; watcherName: string; symbol: string;
  t: number; message: string };
type Pulse = { t: number; tickToDecisionNs: { p50: number; p99: number; p999: number };
  feedLagNs: { p50: number; p99: number }; publishLagNs: { p50: number; p99: number };
  msgsPerSec: number; symbolsLive: number; watchers: number; checksPerSec: number;
  histogram: { boundsNs: number[]; counts: number[] } };
type FeedStatus = { source: string; state: "live" | "stale" | "reconnecting" | "down";
  lastMsgT: number; msgsPerSec: number; reconnectsToday: number };
```

### 10.5 REST endpoints used

| Method and path | Purpose |
|---|---|
| `GET /v0/auth/google/start`, `DELETE /v0/auth/session`, `GET /v0/me` | Sign in (engine-run OAuth), sign out, current user |
| `PATCH /v0/positions/:symbol` | Change a position's stop and target (selected account) |
| `GET /v0/accounts`, `POST /v0/accounts`, `PATCH /v0/accounts/:id`, `GET /v0/profiles` | Paper accounts, autopilot mode, risk profiles |
| `POST /v0/brain/halt`, `POST /v0/brain/resume` | Halt and resume the brain on every account |
| `GET /v0/decisions?account=&action=&symbol=&cursor=`, `POST /v0/decisions/:id/approve`, `POST /v0/decisions/:id/reject` | Journal and Advise-mode proposals |
| `GET /v0/symbols?q=` | Symbol search (symbol, name, sector, tick size) |
| `GET /v0/candles/:symbol?interval=&from=&to=` | Chart history |
| `GET /v0/stats/:symbol` | Key stats grid |
| `GET /v0/markets` | Index cards, breadth, sectors, top lists |
| `GET/PUT /v0/watchlists` | The user's lists |
| `GET/PUT /v0/layouts/:symbol` | Chart drawings and indicators |
| `POST /v0/orders/preview`, `POST /v0/orders`, `PATCH /v0/orders/:id`, `DELETE /v0/orders/:id` | Paper orders |
| `GET /v0/portfolio?range=` | Equity curve, allocation, gates, trade history |
| `GET /v0/brain/scoreboard?window=`, `GET /v0/brain/signals`, `GET /v0/brain/calibration`, `GET /v0/brain/debates?symbol=`, `GET /v0/forecasts/:symbol/history` | Brain screens |
| `GET /v0/watchers`, `GET /v0/watchers/types`, `POST /v0/watchers`, `PATCH /v0/watchers/:id`, `DELETE /v0/watchers/:id` | Watchers |

Request and response shapes for REST follow the entities above; anything not covered
is designed by the builder in `contract.ts` and listed in the pull request.

### 10.6 Mock engine

`mock/` holds a Node server (`npm run mock`, port 7400) implementing every endpoint and
topic above with deterministic synthetic data (seeded random walks) for the 50 NIFTY 50
constituents and the four indices. Flags: `--rate` (ticks per second, default 500),
`--seed`, and `--symbols N` (adds synthetic symbols `SYN001` and up, for load tests).
Test hooks over HTTP force states: feed stale, socket drop, engine down, order
rejection, gate block, and a dev-only demo sign-in. The mock includes a toy brain that,
on accounts in Auto, makes a decision every few seconds (enter, exit or skip) with
sourced reasons and places the matching orders; in Advise it emits proposals with a
60 s expiry instead. It exists only to drive the UI and has no trading logic worth
keeping. The mock is development and
test only and is never bundled into the production build.

## 11. Client architecture

- Subscriptions: Terminal subscribes to quotes for every symbol in all of the user's
  watchlists, their positions, and the indices, so switching lists is instant and
  watcher dots stay current. Other pages subscribe only to what they show.
- `src/data/tickStore.ts`: latest quote per symbol held outside React. Incoming
  messages are applied immediately and listeners notified once per animation frame.
  Components subscribe per symbol with `useSyncExternalStore`.
- Price cells and sparklines update by writing to their own DOM or canvas on the frame
  callback; a tick never re-renders a whole table.
- Tables re-render at most 10 times per second.
- Charts and ECharts load lazily per route.

## 12. Performance budgets

| ID | Budget | How measured |
|---|---|---|
| P-1 | Initial JavaScript at most 250 KB gzip on `/` | Build report in CI |
| P-2 | 60 fps (no frame over 32 ms in a 30 s window) on Terminal with 10 watchlists of 50 symbols each, all subscribed, at 5,000 ticks/s (mock `--symbols 500 --rate 5000`) | Playwright performance trace |
| P-3 | Tick received to pixels painted within one frame | Pulse "engine to screen" plus frame timing |
| P-4 | Largest Contentful Paint at most 1.5 s on desktop, cold load, local engine | Playwright |
| P-5 | Heap growth under 50 MB over 60 minutes of streaming | Playwright long run (nightly) |
| P-6 | Key press to visible response at most 50 ms | Playwright |

## 13. Verification

Unit tests (Vitest): formatters (every row of table 5.4, including lakh and crore
boundaries and negative values), paise conversion, tick store batching, reconnect
backoff sequence, forecast consensus rendering logic, and stale detection.

End-to-end tests (Playwright, against the mock engine, both themes, at 1440 x 900 and
390 x 844):

| ID | Flow |
|---|---|
| E-1 | Sign in, land on Terminal, PAPER badge visible |
| E-2 | Select a watchlist row; chart, ticket and brain card switch symbol; URL updates; reload restores it |
| E-3 | Place a market buy; toast shows; order fills; position appears; P&L moves with ticks |
| E-4 | A blocked risk gate disables submit and shows the reason |
| E-5 | Forecast toggle draws the cone; a symbol with no forecast disables the toggle |
| E-6 | Forcing a stale feed dims prices and shows the stale tag; recovery restores them |
| E-7 | Dropping the socket shows Reconnecting, then Live after reconnect with a fresh snapshot |
| E-8 | Every route renders with zero console errors |
| E-9 | Command palette finds a symbol and navigates by keyboard only |
| E-10 | Research desk hides a point that has no sources |
| E-11 | Calibration never shows "Calibrated" when the engine says calibrating |
| E-12 | Theme switch covers every token; no element keeps a color from the other theme |
| E-13 | No horizontal page scroll at 360, 768, 1280 and 1440 px |
| E-14 | An account on Auto: the brain's decision appears in Decisions and Journal, its order shows `Brain` linked to the decision, and the position shows `Brain` |
| E-15 | An account on Advise: approving a proposal places the order; rejecting places none; an unanswered proposal expires |
| E-16 | Halt stops new brain decisions on every account and shows the banner; Resume restarts them |
| E-17 | Switching accounts changes Autopilot panel, Decisions, Positions, Orders and Portfolio to that account; a new account appears in the switcher |

Visual snapshots: Terminal, Brain and Pulse in both themes at both widths, compared in
CI with a small threshold.

CI (GitHub Actions) on every pull request: lint, typecheck, unit, build with budget
check (P-1), and the end-to-end suite. A pull request merges only when all pass.

## 14. Milestones

Each milestone ships its screens at every width (desktop, tablet and mobile, section 6)
and in both themes; nothing is deferred to a later "responsive" pass.

| # | Milestone | Done when |
|---|---|---|
| M1 | Shell | Tokens, fonts, both themes, TopBar, nav rail and mobile tab bar, StatusBar, routes, sign-in, mock engine skeleton, CI. E-1, E-8, E-12, E-13 pass |
| M2 | Live terminal | Tick store, watchlist, chart and header, connection states. E-2, E-6, E-7, P-2 pass |
| M3 | Paper trading and accounts | Account switcher and New account, manual ticket with preview and gates (bottom sheet on mobile), Orders, Positions, trade markers. E-3, E-4, E-17 pass |
| M4 | Autopilot | Autopilot panel, Decisions tab, Advise proposals, halt and resume with banner, Journal page, mock toy brain. E-14, E-15, E-16 pass |
| M5 | Brain | Brain card, forecast overlay, Brain page, Research desk. E-5, E-10, E-11 pass |
| M6 | Markets and symbol | Markets, Symbol page, News tab, command palette. E-9 passes |
| M7 | Portfolio | Portfolio page with accounts comparison |
| M8 | Watchers and Pulse | Watchers page and tab, Pulse page |
| M9 | Budgets and polish | P-1 to P-6 met on every screen; visual snapshots baselined |

## 15. Decisions log

| # | Decision | Reason |
|---|---|---|
| D-1 | KLineChart for price charts, ECharts for everything else | Open source (Apache 2.0), canvas rendering, fully styleable; TradingView libraries excluded by the owner |
| D-2 | CSS Modules and tokens, no UI kit, no Tailwind | One precise visual system with no competing defaults |
| D-3 | Dark theme first | A trading terminal is used for hours; the design intent is polar night |
| D-4 | Engine is the only server | One backend owns data, auth and rules; the UI stays a client |
| D-5 | JSON frames in v0 | Easy to build and debug; binary can replace it behind the same types |
| D-6 | Google sign-in run by the engine, accounts created on first sign-in | No passwords or email delivery to build; the engine owns identity |
| D-7 | Same origin for UI and engine | First-party cookies work in every browser; no CORS; CSRF by double-submit header |
| D-8 | Every milestone is responsive | Avoids rebuilding screens for small widths later |
| D-9 | The brain trades autonomously; the person supervises | Owner's direction: the brain replaces the human trader. Halt, Advise and Off keep the person in control |
| D-10 | Invite-only sign-in | Safe while the platform is being built; opening sign-up later is an engine allowlist change |
