import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { bytesToHex, keccak256, type Address, type Hex } from "viem";
import { check, type Reader } from "../src/check.ts";
import { NETWORKS, type NetworkName } from "../src/networks.ts";
import launcherBuild from "../src/builds/launcher.json" with { type: "json" };
import tokenBuild from "../src/builds/token.json" with { type: "json" };
import fixtures from "./fixtures/creation-code.json" with { type: "json" };
import { isOrelyxLauncher, isOrelyxToken } from "../src/verify.ts";

// A creation code ends with the runtime code (immutable slots empty), so its tail is a real runtime.
const tail = (creation: string, length: number) => {
  const bytes = Buffer.from(creation.slice(2), "hex");
  return bytes.subarray(bytes.length - length);
};
const launcherRuntime = tail(fixtures.launcher, launcherBuild.runtimeLength);
const tokenRuntime = tail(fixtures.token, tokenBuild.runtimeLength);

/** The Launcher as deployed: four addresses written into the immutable slots. */
function deployedLauncher(seed: number): Hex {
  const bytes = Uint8Array.from(launcherRuntime);
  for (const [start, length] of launcherBuild.immutables) bytes.fill(seed, start + length - 20, start + length);
  return bytesToHex(bytes);
}

const LAUNCHER = NETWORKS.mainnet.launcher as Address;
const COIN = "0x1111111111111111111111111111111111111111";
const CREATOR = "0x2222222222222222222222222222222222222222";
const ZERO = "0x0000000000000000000000000000000000000000";
const tokenCode = bytesToHex(tokenRuntime);

const reader = (codes: Record<string, Hex | undefined>, creators: Record<string, Address> = {}): Reader => ({
  code: async (network: NetworkName, address) => codes[`${network}:${address.toLowerCase()}`],
  creator: async (_n, _l, address) => creators[address.toLowerCase()] ?? ZERO,
});

test("the runtimes cut from the creation codes have the published hashes", () => {
  const masked = Uint8Array.from(launcherRuntime);
  for (const [start, length] of launcherBuild.immutables) masked.fill(0, start, start + length);
  assert.equal(createHash("sha256").update(masked).digest("hex"), launcherBuild.maskedRuntimeSha256);
  assert.equal(keccak256(tokenCode), tokenBuild.runtimeKeccak256);
});

test("the Launcher passes whatever its four addresses are", () => {
  assert.ok(isOrelyxLauncher(deployedLauncher(0x11)));
  assert.ok(isOrelyxLauncher(deployedLauncher(0xab)));
});

test("empty, missing and tampered code do not pass as the Launcher", () => {
  assert.equal(isOrelyxLauncher(undefined), false);
  assert.equal(isOrelyxLauncher("0x"), false);
  const tampered = Uint8Array.from(launcherRuntime);
  tampered[10] ^= 1;
  assert.equal(isOrelyxLauncher(bytesToHex(tampered)), false);
  assert.equal(isOrelyxLauncher(bytesToHex(launcherRuntime.subarray(1))), false);
});

test("a changed byte inside an immutable slot is still masked, outside it is not", () => {
  const [start] = launcherBuild.immutables[0];
  const inSlot = Uint8Array.from(launcherRuntime);
  inSlot[start] = 0xff;
  assert.ok(isOrelyxLauncher(bytesToHex(inSlot)));
});

test("the token passes, a changed token does not, and the Launcher is not a token", () => {
  assert.ok(isOrelyxToken(tokenCode));
  const tampered = Uint8Array.from(tokenRuntime);
  tampered[20] ^= 1;
  assert.equal(isOrelyxToken(bytesToHex(tampered)), false);
  assert.equal(isOrelyxToken(undefined), false);
  assert.equal(isOrelyxToken("0x"), false);
  assert.equal(isOrelyxToken(deployedLauncher(1)), false);
  assert.equal(isOrelyxLauncher(tokenCode), false);
});

test("check: the Launcher", async () => {
  const r = await check(LAUNCHER, "mainnet", reader({ [`mainnet:${LAUNCHER.toLowerCase()}`]: deployedLauncher(3) }));
  assert.equal(r.status, "launcher");
});

test("check: a coin the Launcher launched", async () => {
  const r = await check(COIN, "mainnet", reader({ [`mainnet:${COIN}`]: tokenCode }, { [COIN]: CREATOR }));
  assert.equal(r.status, "coin");
  assert.equal((r as { creator: string }).creator.toLowerCase(), CREATOR);
});

test("check: token code the Launcher did not launch (an earlier launch flow or a copy)", async () => {
  const r = await check(COIN, "mainnet", reader({ [`mainnet:${COIN}`]: tokenCode }));
  assert.equal(r.status, "token-code-only");
});

test("check: on the development network there is no Launcher, so token code alone is reported", async () => {
  const r = await check(COIN, "development", reader({ [`development:${COIN}`]: tokenCode }, { [COIN]: CREATOR }));
  assert.equal(r.status, "token-code-only");
});

test("check: an address with no code", async () => {
  const r = await check(COIN, "mainnet", reader({ [`mainnet:${COIN}`]: "0x" }));
  assert.deepEqual([r.status, (r as { foundOn?: string }).foundOn], ["no-code", undefined]);
});

test("check: another contract", async () => {
  const r = await check(COIN, "mainnet", reader({ [`mainnet:${COIN}`]: "0x6080" }));
  assert.equal(r.status, "other-contract");
});

test("check: a wrong network flag points to the right network", async () => {
  const r = await check(LAUNCHER, "development", reader({ [`mainnet:${LAUNCHER.toLowerCase()}`]: deployedLauncher(2) }));
  assert.equal(r.status, "no-code");
  assert.equal((r as { foundOn?: string }).foundOn, "mainnet");
});

test("check: the other network failing does not break the answer", async () => {
  const failing: Reader = {
    code: async (network) => {
      if (network === "mainnet") throw new Error("rpc down");
      return "0x";
    },
    creator: async () => ZERO,
  };
  assert.equal((await check(COIN, "development", failing)).status, "no-code");
});

test("check: not an address", async () => {
  assert.equal((await check("hello", "mainnet", reader({}))).status, "invalid-address");
  assert.equal((await check("0x123", "mainnet", reader({}))).status, "invalid-address");
});

test("check: the same input gives the same result twice", async () => {
  const read = reader({ [`mainnet:${COIN}`]: tokenCode }, { [COIN]: CREATOR });
  assert.deepEqual(await check(COIN, "mainnet", read), await check(COIN, "mainnet", read));
});
