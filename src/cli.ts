#!/usr/bin/env -S npx tsx
// Usage: tsx src/cli.ts <address> [--network mainnet|development]
// Exit code: 0 the Orelyx Launcher or a coin it launched, 1 anything else, 2 bad input or the network could not be read.
import { check } from "./check.ts";
import { NETWORKS, type NetworkName } from "./networks.ts";

const args = process.argv.slice(2);
const flag = args.indexOf("--network");
let network: NetworkName = "mainnet";
if (flag !== -1) {
  const value = args.splice(flag, 2)[1];
  if (!value || !(value in NETWORKS)) {
    console.error(`Unknown network "${value ?? ""}". Use mainnet (4663) or development (46630).`);
    process.exit(2);
  }
  network = value as NetworkName;
}
const input = args[0];
if (!input || args.length > 1) {
  console.error("Usage: tsx src/cli.ts <address> [--network mainnet|development]");
  process.exit(2);
}

try {
  const r = await check(input, network);
  const where = NETWORKS[network];
  const link = (a: string) => `${where.explorer}/address/${a}`;
  switch (r.status) {
    case "invalid-address":
      console.error(`"${r.input}" is not an address. Expected 0x followed by 40 hex characters.`);
      process.exit(2);
    case "launcher":
      console.log(`${r.address} is the Orelyx Launcher on ${where.name} (${where.id}).`);
      console.log(link(r.address));
      process.exit(0);
    case "coin":
      console.log(`${r.address} is an Orelyx coin on ${where.name} (${where.id}), launched by the Orelyx Launcher.`);
      console.log(`Creator ${r.creator}. Its liquidity is held by the Launcher, which cannot remove it.`);
      console.log(link(r.address));
      process.exit(0);
    case "token-code-only":
      console.log(`Not launched by the Orelyx Launcher. ${r.address} runs the Orelyx token code on ${where.name} (${where.id}), but the Launcher has no record of it, so nothing locks its liquidity.`);
      process.exit(1);
    case "no-code":
    case "other-contract": {
      const reason = r.status === "no-code" ? `There is no contract at ${r.address} on ${where.name} (${where.id}).` : `${r.address} is a contract on ${where.name} (${where.id}), but not an Orelyx contract.`;
      console.log(`Not an Orelyx contract. ${reason}`);
      if (r.foundOn) console.log(`It is an Orelyx contract on ${NETWORKS[r.foundOn].name} (${NETWORKS[r.foundOn].id}). Run again with --network ${r.foundOn}.`);
      process.exit(1);
    }
  }
} catch (e) {
  console.error(`Could not read ${NETWORKS[network].name}: ${(e as Error).message.split("\n")[0]}`);
  process.exit(2);
}
