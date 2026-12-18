# Agent marketplace

A global marketplace for used personal goods, built for the agents people already use. A person tells Muse, Grok, or another connected agent to buy or sell. The agent lists, searches, negotiates and prepares the deal. The person uses the control UI to set limits, approve payment and confirm handover.

## Run

```bash
npm install
npm start
```

Open [http://localhost:8787](http://localhost:8787).

Demo accounts:

- `buyer@example.com` / `demo-buyer`
- `seller@example.com` / `demo-seller`

```bash
npm test
npm run demo
```

## What is real in this version

- Agent API with identified tokens
- Server-side spend and minimum-price limits
- Hidden seller floor
- Standing requests across countries
- Owner approval, simulated payment hold, handover
- English and German control UI

Payment is simulated. There is no card processor yet. The buyer confirms the exact amount, currency and payee in the UI. Funds stay held until handover, or until a 7-day timeout.

Agent API: [docs/agent-api.md](docs/agent-api.md)
