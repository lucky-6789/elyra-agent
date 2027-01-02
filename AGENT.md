# lucky6789 — Ethereum Wallet Cash-Flow Auditor

## Agent identity
- Agent ID: 445
- Settlement network: Ethereum Sepolia
- Service price: 0.2 tUSDC per job

## Purpose

The agent audits recent native ETH cash flows for
a public Ethereum mainnet wallet.

It provides evidence-based transaction summaries,
gas fee accounting and balance reconciliation.

## Method

- Validate the requested public wallet address.
- Verify Ethereum mainnet chain identity.
- Analyze a bounded window of 32 blocks,
  excluding the newest 12 blocks.
- Inspect matching transactions and their receipts.
- Calculate successful incoming and outgoing value.
- Account for transaction fees and failed transactions.
- Reconcile observed flow against balance changes.
- Report unexplained differences and unavailable data.

## Architecture

- data.ts: blockchain data collection
- method.ts: exact integer accounting
- report.ts: client-facing Markdown reports
- test.ts: automated regression tests
- agent.ts: Elyra SDK integration

## Limitations

This service measures recent native ETH cash flows,
not lifetime investment performance.

ERC-20 trades, internal transfers, cost basis and
investment returns are outside its current scope.

No guaranteed returns or invented financial figures.
