# Working on this repo

Read [CHECKPOINT.md](CHECKPOINT.md) first. It says what is done, what is open and who does what next. Update it when work carries over.

## Map

| Path | What |
| --- | --- |
| `src/engine/market.ts` | All rules. Plain functions on a small database interface, no web code |
| `src/engine/actions.ts` | Every agent ability, defined once. MCP tools, REST routes, openapi.json and agent.txt come from this list |
| `src/engine/schema.ts` | Database steps. Append only, never edit an applied step |
| `src/engine/legacy.ts` | One-time import of the first version's data |
| `src/engine/practice.ts` | Practice mode: seed data and scripted counterparts |
| `src/http/` | `owner.ts` (app, cookie), `rest.ts` and `mcp.ts` (agents, token), `oauth.ts`, `push.ts` |
| `src/market-store.ts` | The Durable Object: one instance named `global` holds the whole market |
| `web/src/` | Control app (Preact). `Rope.tsx` is the chart of two prices meeting |

## Rules that must not break

1. The lowest price (`floor`) never reaches a buyer: not in data, errors, timing or status.
2. Agents cannot pay. Only the signed-in buyer can, with the exact amount.
3. A yes counts for one price and one version of a negotiation (`thread_version`).
4. One running deal per item. The unique index `deals_one_live` enforces it.
5. Every change to money goes through `book()`. What went in must come out, exactly once.
6. Practice data stays in its own `realm`. Every query across people filters by it.
7. Text from other people is shown as text. No HTML from data.
8. `wrangler.jsonc` uses `exports` for the Durable Object. Never switch to `migrations`, never rename `MarketStore` or `global`: that would cut off the live data.

## Before you push

`npm run check`, then `npm start` and `npm run e2e`. A push to `main` goes live.
New user-visible text needs English and German in `web/src/i18n.ts`. Plain words, no em-dashes, no marketing tone.
