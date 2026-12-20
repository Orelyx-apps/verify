import { createPublicClient, getAddress, http, isAddress, parseAbi, zeroAddress, type Address, type Hex } from "viem";
import { NETWORKS, type NetworkName } from "./networks.ts";
import { isOrelyxLauncher, isOrelyxToken } from "./verify.ts";

export type Result =
  /** The address is the Orelyx Launcher. */
  | { status: "launcher"; address: Address; network: NetworkName }
  /** An Orelyx token that the Launcher launched: its liquidity is locked. `creator` is read from the Launcher. */
  | { status: "coin"; address: Address; network: NetworkName; creator: Address }
  /** The code is OrelyxToken, but the Launcher did not launch it (or there is no Launcher on this network). */
  | { status: "token-code-only"; address: Address; network: NetworkName; foundOn?: NetworkName }
  | { status: "no-code"; address: Address; network: NetworkName; foundOn?: NetworkName }
  | { status: "other-contract"; address: Address; network: NetworkName; foundOn?: NetworkName }
  | { status: "invalid-address"; input: string };

/** What the check needs from the chain. `undefined` means the RPC could not be reached. */
export type Reader = {
  code: (network: NetworkName, address: Address) => Promise<Hex | undefined>;
  /** `creator` of `Launcher.coins(address)`; `zeroAddress` when the Launcher did not launch it. */
  creator: (network: NetworkName, launcher: Address, address: Address) => Promise<Address>;
};

const launcherAbi = parseAbi(["function coins(address) view returns (address creator, uint256 positionId, uint64 launchTime)"]);

const clients = new Map<NetworkName, ReturnType<typeof createPublicClient>>();
const client = (n: NetworkName) => {
  if (!clients.has(n)) clients.set(n, createPublicClient({ transport: http(NETWORKS[n].rpc, { timeout: 10_000, retryCount: 1 }) }));
  return clients.get(n)!;
};

export const rpcReader: Reader = {
  code: (network, address) => client(network).getCode({ address }),
  creator: async (network, launcher, address) => {
    const [creator] = await client(network).readContract({ address: launcher, abi: launcherAbi, functionName: "coins", args: [address] });
    return creator;
  },
};

const other = (n: NetworkName): NetworkName => (n === "mainnet" ? "development" : "mainnet");
const hasCode = (c: Hex | undefined) => !!c && c !== "0x";

async function classify(address: Address, network: NetworkName, read: Reader): Promise<Result> {
  const code = await read.code(network, address);
  if (isOrelyxLauncher(code)) return { status: "launcher", address, network };
  if (isOrelyxToken(code)) {
    const launcher = (NETWORKS[network] as { launcher?: Address }).launcher;
    if (launcher) {
      const creator = await read.creator(network, launcher, address);
      if (creator !== zeroAddress) return { status: "coin", address, network, creator: getAddress(creator) };
    }
    return { status: "token-code-only", address, network };
  }
  return hasCode(code) ? { status: "other-contract", address, network } : { status: "no-code", address, network };
}

/** Checks one address. When it is not an Orelyx contract on `network`, the other network is tried so a wrong flag is explained. */
export async function check(input: string, network: NetworkName, read: Reader = rpcReader): Promise<Result> {
  if (!isAddress(input, { strict: false })) return { status: "invalid-address", input };
  const address = getAddress(input.toLowerCase());
  const result = await classify(address, network, read);
  if (result.status === "no-code" || result.status === "other-contract") {
    try {
      const there = await classify(address, other(network), read);
      if (there.status === "launcher" || there.status === "coin" || there.status === "token-code-only") result.foundOn = other(network);
    } catch {
      // The other network is only a hint.
    }
  }
  return result;
}
