import type { Address } from "viem";

export type Network = { id: number; name: string; rpc: string; explorer: string; launcher?: Address };

export const NETWORKS = {
  mainnet: {
    id: 4663,
    name: "Robinhood Chain",
    rpc: "https://rpc.mainnet.chain.robinhood.com",
    explorer: "https://robinhoodchain.blockscout.com",
    launcher: "0xc443BE67e2DAfCf19b9Cdbbf41B65e9C5930A080",
  },
  development: {
    id: 46630,
    name: "Robinhood Chain development network",
    rpc: "https://rpc.testnet.chain.robinhood.com",
    explorer: "https://explorer.testnet.chain.robinhood.com",
  },
} as const satisfies Record<string, Network>;

export type NetworkName = keyof typeof NETWORKS;
