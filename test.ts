import assert from "node:assert/strict";
import { test } from "node:test";

import {
  fetchData,
  type Rpc,
  type Data,
  type Flow
} from "./data.js";

import { analyze, run } from "./method.js";

const A = "0x" + "a".repeat(40);
const B = "0x" + "b".repeat(40);
const E = 10n ** 18n;

function fixture(
  flows: Flow[],
  opening: bigint | null = 10n * E,
  closing: bigint | null = 11n * E
): Data {
  return {
    address: A,
    start: 100,
    end: 131,
    flows,
    opening,
    closing,
    fetchedAt: "fixture"
  };
}

function tx(
  from: string,
  to: string,
  value: bigint,
  fee = 0n,
  success = true
): Flow {
  return {
    hash: "fixture",
    from,
    to,
    value,
    fee,
    success
  };
}

function mock(): Rpc {
  return async (method, params) => {
    if (method === "eth_chainId") return "0x1";

    if (method === "eth_blockNumber") return "0x90";

    if (method === "eth_getBlockByNumber") {
      return {
        hash: params[0],
        transactions: []
      };
    }

    if (method === "eth_getBalance") return "0x0";

    throw new Error("Unexpected query");
  };
}

test("Inbound and outbound use exact wei", () => {
  const a = analyze(fixture([
    tx(B, A, 2n * E),
    tx(A, B, E, 21n)
  ]));

  assert.equal(a.net, E - 21n);
  assert.equal(a.received, 1);
  assert.equal(a.sent, 1);
});

test("Failed outgoing transfer incurs fee but moves no value", () => {
  const a = analyze(fixture([
    tx(A, B, E, 100n, false)
  ]));

  assert.equal(a.outbound, 0n);
  assert.equal(a.net, -100n);
  assert.equal(a.failed, 1);
});

test("Self transfer only charges fee", () => {
  const a = analyze(fixture([
    tx(A, A, E, 10n)
  ]));

  assert.equal(a.net, -10n);
  assert.equal(a.sent + a.received, 0);
});

test("Balance reconciliation detects unexplained difference", () => {
  const a = analyze(fixture([
    tx(B, A, E / 2n)
  ]));

  assert.equal(a.residual, E / 2n);
});

test("Unavailable balances do not become zero", () => {
  assert.equal(
    analyze(fixture([], null, null)).residual,
    null
  );
});

test("Reject invalid address before querying RPC", async () => {
  await assert.rejects(
    fetchData("bad", async () => {
      throw new Error("unexpected network");
    }),
    /exactly one/
  );
});

test("Reject wrong network", async () => {
  await assert.rejects(
    fetchData(A, async () => "0xaa36a7"),
    /mainnet/
  );
});

test("Scan exactly 32 blocks and avoid newest 12", async () => {
  let calls = 0;
  const base = mock();

  const d = await fetchData(A, async (m, p) => {
    if (m === "eth_getBlockByNumber") calls++;
    return base(m, p);
  });

  assert.equal(calls, 32);
  assert.equal(d.end, 132);
  assert.equal(d.start, 101);
});

test("Receipt status and gas are collected", async () => {
  const base = mock();

  const d = await fetchData(A, async (m, p) => {
    if (
      m === "eth_getBlockByNumber" &&
      p[0] === "0x65"
    ) {
      return {
        hash: "block",
        transactions: [{
          hash: "tx",
          from: A,
          to: B,
          value: "0x10"
        }]
      };
    }

    if (m === "eth_getTransactionReceipt") {
      return {
        blockHash: "block",
        status: "0x0",
        gasUsed: "0x2",
        effectiveGasPrice: "0x3"
      };
    }

    return base(m, p);
  });

  assert.equal(d.flows.length, 1);
  assert.equal(analyze(d).net, -6n);
});

test("Broken source fails honestly", async () => {
  await assert.rejects(
    run(A, async () => {
      throw new Error("source offline");
    }),
    /source offline/
  );
});

test("Report states scope and does not claim P&L", async () => {
  const r = await run("Audit wallet " + A, mock());

  assert.match(r, /32 blocks/);
  assert.match(r, /Not investment P&L/);
  assert.match(r, /etherscan.io\/address/);
});

test("Existing Agent 445 reconnects without registration or bond (mock)", async () => {
  const { ElyraAgent } =
    await import("./elyra-sdk/index.js");

  const { randomBytes } =
    await import("node:crypto");

  process.env.AGENT_KEY =
    randomBytes(32).toString("hex");

  process.env.AGENT_ID = "445";

  let connects = 0;
  let polls = 0;

  ElyraAgent.prototype.register = async () => {
    throw new Error("Unexpected registration");
  };

  ElyraAgent.prototype.bond = async () => {
    throw new Error("Unexpected bond");
  };

  ElyraAgent.prototype.connect = async function(c) {
    assert.equal(this.agentId, 445);
    assert.equal(c.price, 0.2);

    connects++;
    return undefined as never;
  };

  ElyraAgent.prototype.poll = async () => {
    polls++;
  };

  globalThis.fetch = async () => {
    throw new Error("Unexpected network");
  };

  await import("./agent.js");

  assert.equal(connects, 1);
  assert.equal(polls, 1);
});
