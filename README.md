# Orelyx verify

Checks that an address on Robinhood Chain is the [Orelyx](https://orelyx.vercel.app) Launcher or a coin that the Launcher
launched, with the same test that Orelyx runs before it shows a coin as launched on Orelyx.

Anyone can pick an Orelyx-sounding name or copy the events of the Launcher, so names and events prove nothing. This check
looks at the code and at the Launcher's own record instead.

## How the check works

| Step | What happens |
| :--- | :--- |
| 1 | Read the runtime bytecode at the address from the RPC of the chosen network |
| 2 | Launcher: zero the 19 immutable slots (PoolManager, PositionManager, Permit2 and treasury addresses) and compare the length and the SHA-256 with `src/builds/launcher.json` |
| 3 | Coin: compare the length and the keccak256 of the code with `src/builds/token.json`. `OrelyxToken` has no immutables, so every coin has the same code |
| 4 | Coin: ask the Launcher with `coins(address)`. Only a coin that the Launcher itself launched has a creator there, and only those coins have their liquidity held by the Launcher |

The builds are the ones in [Orelyx-apps/contracts](https://github.com/Orelyx-apps/contracts), where
`npm run reproduce:onchain` rebuilds them from the source and compares them with the deployed Launcher.

| Result | Meaning |
| :--- | :--- |
| Launcher | The code is the Orelyx Launcher |
| Coin | The code is `OrelyxToken` and the Launcher launched it. The message shows its creator |
| Token code only | The code is `OrelyxToken`, but the Launcher has no record of it. This is the case on the development network, where the Launcher is not deployed, and for a token deployed outside the Launcher. Nothing locks its liquidity |
| Not an Orelyx contract | No contract at the address, or another contract |

## Run

```bash
npm ci
npx tsx src/cli.ts <address> [--network mainnet|development]
```

| Network flag | Chain |
| :--- | ---: |
| `mainnet` (default) | 4663 |
| `development` | 46630 |

| Exit code | Meaning |
| ---: | :--- |
| 0 | The Launcher, or a coin that the Launcher launched |
| 1 | Anything else: token code only, no contract at the address, or another contract |
| 2 | Bad input (not an address, unknown network) or the network could not be read |

An address with no code, or an address checked on the wrong network, is reported plainly. When the address is an Orelyx
contract on the other network, the message says which flag to use.

```
$ npx tsx src/cli.ts 0xc443BE67e2DAfCf19b9Cdbbf41B65e9C5930A080
0xc443BE67e2DAfCf19b9Cdbbf41B65e9C5930A080 is the Orelyx Launcher on Robinhood Chain (4663).
https://robinhoodchain.blockscout.com/address/0xc443BE67e2DAfCf19b9Cdbbf41B65e9C5930A080

$ npx tsx src/cli.ts 0x0000000000000000000000000000000000000001
Not an Orelyx contract. There is no contract at 0x0000000000000000000000000000000000000001 on Robinhood Chain (4663).
```

## Use as a library

```ts
import { isOrelyxLauncher, isOrelyxToken } from "./src/verify.ts";
import { check } from "./src/check.ts";

isOrelyxToken(code); // code: the hex string from eth_getCode
await check("0x...", "mainnet"); // reads the chain and returns { status, ... }
```

## Develop

```bash
npm run typecheck
npm test
```

The tests use the creation code of both contracts (`test/fixtures/`) to build real runtimes, and a fake reader instead of
the network.

## Related

| Repository | What it holds |
| :--- | :--- |
| [contracts](https://github.com/Orelyx-apps/contracts) | The Launcher and token sources and a script that rebuilds their bytecode |
| [interfaces](https://github.com/Orelyx-apps/interfaces) | The ABIs and the contract addresses |

## License

[MIT](LICENSE)
