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

Specification only. The build follows [docs/UI-SPEC.md](docs/UI-SPEC.md).

## Working rules

- `main` holds only reviewed, working code. Every change arrives through a pull request.
- One branch per change, named `feat/...`, `fix/...` or `docs/...`.
- Every commit is a complete, meaningful step with a short plain message.
