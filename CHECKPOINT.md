# Checkpoint

Updated 26 December 2026 by Claude (cloud session for David).

## State

Rebuilt from the 18 December version: new engine, control app, agent access (MCP, OAuth, REST), practice mode.
Working name **Feilsch**. It is a placeholder: name, domain and trademark are not checked.
Focus is Austria, Germany and Switzerland: German first, new accounts buy only from these three until changed.

| What | Where |
| --- | --- |
| Live | https://agent-marketplace.davenport-agent-marketplace.workers.dev |
| Hosting | Cloudflare Worker `agent-marketplace`, one Durable Object `global` |
| Version that was live before | commit `dc173bf` (from David's Mac, was never pushed) |
| Rules | [docs/rules.md](docs/rules.md) |
| How to work here | [AGENTS.md](AGENTS.md) |

## Checked on 26 December 2026

- `npm run check`: types and 49 engine and import tests.
- `npm run e2e` on a local Worker: sign-up, REST, MCP with two official clients, OAuth, full purchase.
- Upgrade rehearsal: ran `dc173bf` locally, created accounts, items, a photo and an offer, then started this version on the same storage. Logins, sessions, agent keys, prices, photo and offer all worked.
- Screens at 320 to 1920 px wide, light and dark, German and English. Animations looked at frame by frame.

## Not done or not checked

- Payments are simulated. No money moves.
- No email: no address check, no password reset.
- No imprint, terms or privacy policy. Needed before inviting strangers in Austria or Germany.
- Not tried on a real phone, in Safari, with a real push message, or from a real Claude account.
- A dispute nobody settles ends by a fixed rule after 21 days. Nobody arbitrates.
- A stolen and reused refresh key is refused but does not shut down the whole connection.
- Open live connections survive a password change until they reconnect.
- If the old version used one photo for several items, only the first item keeps it.
- Everything runs in one Durable Object. Fine for a pilot, needs splitting for real volume.
- Old data stays stored for 30 days after the upgrade, then the app deletes it.

## Next

| Action | Owner |
| --- | --- |
| Connect a real Claude account to the live address and trade one item with a friend | David |
| Decide the name, then check domain and trademark | David |
| Imprint, terms, privacy, email sending, payment provider | open |
