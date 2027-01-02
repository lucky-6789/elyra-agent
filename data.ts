export type Rpc = (
  method: string,
  params: unknown[]
) => Promise<any>;

export type Flow = {
  hash: string;
  from: string;
  to: string | null;
  value: bigint;
  fee: bigint;
  success: boolean;
};

export type Data = {
  address: string;
  start: number;
  end: number;
  flows: Flow[];
  opening: bigint | null;
  closing: bigint | null;
  fetchedAt: string;
};

const RPC =
  process.env.RPC_URL ||
  "https://ethereum-rpc.publicnode.com";

const hex = (n: number) => "0x" + n.toString(16);

function quantity(v: unknown): bigint {
  if (
    typeof v !== "string" ||
    !/^0x[0-9a-f]+$/i.test(v)
  ) {
    throw new Error("Invalid RPC quantity");
  }

  return BigInt(v);
}

export async function rpc(
  method: string,
  params: unknown[]
): Promise<any> {
  const response = await fetch(RPC, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error("RPC HTTP " + response.status);
  }

  const body = await response.json();

  if (body.error || body.result === undefined) {
    throw new Error("RPC query failed");
  }

  return body.result;
}

export async function fetchData(
  request: string,
  read: Rpc = rpc
): Promise<Data> {
  const addresses =
    request.match(/\b0x[a-fA-F0-9]{40}\b/g) || [];

  if (addresses.length !== 1) {
    throw new Error(
      "Supply exactly one public Ethereum address."
    );
  }

  const address = addresses[0].toLowerCase();

  if (quantity(await read("eth_chainId", [])) !== 1n) {
    throw new Error(
      "This analysis requires Ethereum mainnet RPC."
    );
  }

  const end =
    Number(quantity(await read("eth_blockNumber", []))) - 12;

  if (!Number.isSafeInteger(end) || end < 32) {
    throw new Error("Invalid block height");
  }

  const start = end - 31;
  const flows: Flow[] = [];

  for (let n = start; n <= end; n += 4) {
    const blocks = await Promise.all(
      Array.from(
        { length: Math.min(4, end - n + 1) },
        (_, i) => read(
          "eth_getBlockByNumber",
          [hex(n + i), true]
        )
      )
    );

    for (const block of blocks) {
      if (!Array.isArray(block?.transactions)) {
        throw new Error("Block data incomplete");
      }

      for (const tx of block.transactions) {
        const from = tx.from?.toLowerCase();
        const to = tx.to?.toLowerCase() ?? null;

        if (from !== address && to !== address) {
          continue;
        }

        const receipt = await read(
          "eth_getTransactionReceipt",
          [tx.hash]
        );

        if (!receipt || receipt.blockHash !== block.hash) {
          throw new Error("Receipt missing or block changed");
        }

        const status = quantity(receipt.status);

        if (status !== 0n && status !== 1n) {
          throw new Error("Invalid receipt status");
        }

        const fee = from === address
          ? quantity(receipt.gasUsed) *
            quantity(receipt.effectiveGasPrice) +
            (
              receipt.blobGasUsed == null
                ? 0n
                : quantity(receipt.blobGasUsed) *
                  quantity(receipt.blobGasPrice)
            )
          : 0n;

        flows.push({
          hash: tx.hash,
          from,
          to,
          value: quantity(tx.value),
          fee,
          success: status === 1n
        });
      }
    }
  }

  let opening: bigint | null = null;
  let closing: bigint | null = null;

  try {
    opening = quantity(
      await read("eth_getBalance", [
        address,
        hex(start - 1)
      ])
    );

    closing = quantity(
      await read("eth_getBalance", [
        address,
        hex(end)
      ])
    );
  } catch {
    opening = closing = null;
  }

  return {
    address,
    start,
    end,
    flows,
    opening,
    closing,
    fetchedAt: new Date().toISOString()
  };
}
