// Pure checks on on-chain runtime bytecode. Anyone can deploy a contract with an ORELYX-sounding name or emit the same
// events, so only the code itself proves that a contract is the Orelyx Launcher or an Orelyx token.
import { createHash } from "node:crypto";
import { hexToBytes, keccak256, type Hex } from "viem";
import launcherBuild from "./builds/launcher.json" with { type: "json" };
import tokenBuild from "./builds/token.json" with { type: "json" };

export type LauncherBuild = { runtimeLength: number; immutables: number[][]; maskedRuntimeSha256: string };
export type TokenBuild = { runtimeLength: number; runtimeKeccak256: string };

export const LAUNCHER_BUILDS: LauncherBuild[] = [launcherBuild];
export const TOKEN_BUILDS: TokenBuild[] = [tokenBuild];

const empty = (code: Hex | undefined): code is undefined | "0x" => !code || code === "0x";

/** True when `code` is the Launcher runtime once the immutable slots (PoolManager, PositionManager, Permit2, treasury) are zeroed. */
export function isOrelyxLauncher(code: Hex | undefined, builds: LauncherBuild[] = LAUNCHER_BUILDS): boolean {
  if (empty(code)) return false;
  const raw = hexToBytes(code);
  return builds.some((b) => {
    if (raw.length !== b.runtimeLength) return false;
    const bytes = raw.slice();
    for (const [start, length] of b.immutables) bytes.fill(0, start, start + length);
    return createHash("sha256").update(bytes).digest("hex") === b.maskedRuntimeSha256;
  });
}

/** True when `code` is exactly the runtime of OrelyxToken. The token has no immutables, so no masking is needed. */
export function isOrelyxToken(code: Hex | undefined, builds: TokenBuild[] = TOKEN_BUILDS): boolean {
  if (empty(code)) return false;
  const raw = hexToBytes(code);
  return builds.some((b) => raw.length === b.runtimeLength && keccak256(code) === b.runtimeKeccak256);
}
