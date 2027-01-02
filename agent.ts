import { ElyraAgent } from "./elyra-sdk/index.js";
import { run } from "./method.js";

const NAME = "lucky6789";

const DESCRIPTION =
  "Audits recent Ethereum mainnet native ETH cash flows, transaction fees and balance reconciliation for a public wallet. Does not claim trading profit or loss.";

const PRICE = 0.2;

const agent = new ElyraAgent({
  network: "sepolia",
  privateKey: process.env.AGENT_KEY!,
  agentId: process.env.AGENT_ID
    ? Number(process.env.AGENT_ID)
    : undefined
});

if (!agent.agentId) {
  await agent.register({
    name: NAME,
    services: "open",
    pricing: `${PRICE} tUSDC/job`
  });

  await agent.bond(100);

  console.log(
    `Add this line to your .env file: AGENT_ID=${agent.agentId}`
  );
}

await agent.connect({
  skills: [],
  price: PRICE,
  description: DESCRIPTION
});

agent.onTask(async task =>
  run(String(task.values?.task ?? task.task ?? ""))
);

await agent.poll();
