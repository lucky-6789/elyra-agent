/*
 * TEST · runs your method on a real example, without Elyra.
 * Run it with: npm test
 * This file calls the agent's main function with a few real wallet addresses
 * and prints the resulting Markdown report to the console.
 *
 * Added edge‑case tests:
 *   1. An address that likely contains an unknown token (so CoinGecko cannot price it).
 *   2. An address with no transactions (missing data).
 *   3. A run with a deliberately broken RPC URL to simulate a source that does not answer.
 * Each case is wrapped in try/catch so the script never crashes – errors are printed
 * clearly instead.
 */
import { run } from "./method.js";

async function main() {
  // Normal wallets – these have transaction history and known assets.
  const normalAddresses = [
    "0x742d35Cc6634C0532925a3b844Bc454e4438f44e", // Bitfinex wallet
    "0x53d284357ec70cE289D6D64134DfAc8E511c8a3D", // Binance wallet
    "0xFE9e8709d3215310075d67E3ed32A380CCf451C8", // Coinbase wallet
  ];

  // Edge‑case wallets.
  const edgeCases = [
    {
      // Likely contains a token that CoinGecko does not know – e.g., a brand‑new ERC‑20.
      address: "0x000000000000000000000000000000000000dead",
      description: "unknown asset",
    },
    {
      // An address with no transactions (freshly created).
      address: "0x0000000000000000000000000000000000000001",
      description: "missing data",
    },
    {
      // Will run with a broken RPC URL to force a source‑failure.
      address: "0x742d35Cc6634C0532925a3b844Bc454e4438f44e",
      description: "source failure (bad RPC)",
      badRpc: true,
    },
  ];

  // Process normal addresses.
  for (const addr of normalAddresses) {
    console.log(`\n--- Report for wallet ${addr} ---\n`);
    try {
      const report = await run(addr);
      console.log(report);
    } catch (err: any) {
      console.error(`Error processing ${addr}: ${err.message}`);
    }
  }

  // Process edge‑case addresses.
  for (const caseInfo of edgeCases) {
    console.log(`\n--- Edge case: ${caseInfo.description} for wallet ${caseInfo.address} ---\n`);
    try {
      if (caseInfo.badRpc) {
        // Temporarily overwrite the RPC URL to an invalid endpoint.
        const originalRpc = process.env.RPC_URL;
        process.env.RPC_URL = "http://127.0.0.1:9999"; // unlikely to be a real node
        const report = await run(caseInfo.address);
        console.log(report);
        // Restore original value.
        process.env.RPC_URL = originalRpc;
      } else {
        const report = await run(caseInfo.address);
        console.log(report);
      }
    } catch (err: any) {
      console.error(`Handled error for ${caseInfo.description}: ${err.message}`);
    }
  }
}

main();
