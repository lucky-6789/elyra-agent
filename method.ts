import {
  fetchData,
  type Data,
  type Rpc
} from "./data.js";

import { render } from "./report.js";

export function analyze(d: Data) {
  let inbound = 0n;
  let outbound = 0n;
  let gas = 0n;

  let received = 0;
  let sent = 0;
  let failed = 0;

  for (const t of d.flows) {
    gas += t.fee;

    if (!t.success) {
      failed++;
      continue;
    }

    if (
      t.from === d.address &&
      t.to === d.address
    ) {
      continue;
    }

    if (t.to === d.address && t.value > 0n) {
      inbound += t.value;
      received++;
    }

    if (t.from === d.address && t.value > 0n) {
      outbound += t.value;
      sent++;
    }
  }

  const net = inbound - outbound - gas;

  const delta =
    d.opening !== null && d.closing !== null
      ? d.closing - d.opening
      : null;

  return {
    inbound,
    outbound,
    gas,
    net,
    received,
    sent,
    failed,
    delta,
    residual: delta === null ? null : delta - net
  };
}

function eth(n: bigint | null): string {
  if (n === null) return "unavailable";

  const sign = n < 0n ? "-" : "";
  const abs = n < 0n ? -n : n;

  return sign +
    (abs / 10n ** 18n) +
    "." +
    (abs % 10n ** 18n)
      .toString()
      .padStart(18, "0")
      .replace(/0+$/, "")
      .padEnd(1, "0") +
    " ETH";
}

export async function run(
  request: string,
  read?: Rpc
): Promise<string> {
  const d = await fetchData(request, read);
  const a = analyze(d);

  return render({
    title: "Ethereum wallet cash-flow audit",

    points: [
      "Wallet: " + d.address,

      "Confirmed block window: " +
        d.start + "–" + d.end + " (32 blocks)",

      "Successful inbound: " +
        a.received + " | outbound: " + a.sent,

      "Failed related transactions: " + a.failed,

      "Incoming native value: " + eth(a.inbound),

      "Outgoing native value: " + eth(a.outbound),

      "Sender fees: " + eth(a.gas),

      "Observed net native flow: " + eth(a.net),

      "Actual balance change: " + eth(a.delta),

      "Unexplained balance change: " + eth(a.residual),

      "Not investment P&L: token trades, internal transfers and cost basis are not measured.",

      "A zero result in this window does not establish inactivity over the wallet lifetime."
    ],

    evidence: [
      "Ethereum mainnet JSON-RPC; observed " +
        d.fetchedAt,

      "https://etherscan.io/address/" + d.address,

      ...d.flows.slice(0, 5).map(
        t => "https://etherscan.io/tx/" + t.hash
      )
    ]
  });
}
