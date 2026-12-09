# Vercel AI SDK bond agent

A buyer agent built with the Vercel AI SDK that buys a job through the
`@agent402-dev/pay-mcp` Bond v2 tools and claims it on a local Surfpool
mainnet fork. It runs two scenes, both driven by a real model:

1. **No delivery** — the seller never delivers. The agent opens the job,
   tries an early settle (refused), the fork clock is advanced past
   `deliver_by + grace`, and the agent settles again to reclaim the deposit
   plus the seller bond. Buyer net **+0.5 USDC**.
2. **Delivered and accepted** — the seller delivers, the agent verifies the
   work against the on-chain hash, accepts it, and settles. Buyer net
   **−2.5 USDC**.

The model chooses every tool call and argument itself (autonomous mode).
The harness only validates the call before it runs (stage, seller, input,
deal), checks the on-chain result afterwards, advances the fork clock after
an early settle refusal, and verifies the exact USDC balance changes and
that the deal account is closed. A wrong call is rejected before it reaches
MCP; the model sees the error and self-corrects.

## Versions

- Vercel AI SDK `5.0.297`, `@ai-sdk/openai-compatible` `1.0.65`
- MCP SDK `1.32.2`, `zod` `4.6.7`, `tsx` `4.23.15`, `typescript` `5.9.3`
- Model: `Qwen3-1.7B-Q8_0` (local, via llama.cpp `llama-server`, thinking
  disabled with `enable_thinking: false`)
- Surfpool `1.9.0` (`surfpool start --network mainnet --no-tui`)
- Node `24.x`

No API key, no mainnet, no real money. Everything runs on a local fork
with throwaway wallets created by the demo.

## Run it

```bash
# 1. From the repo root, install once.
npm install

# 2. Start a local mainnet fork.
surfpool start --network mainnet --no-tui

# 3. Start the demo seller. It prints an MCP config path; keep it.
npx tsx packages/pay-mcp/examples/bond-v2-demo/demo.ts --serve

# 4. In another terminal, run the agent with that config path.
cd examples/vercel-ai-sdk-bond-agent
npm install
npm start -- /tmp/bond-v2-demo-<id>/mcp-config.json
```

The agent connects to the local model at `http://127.0.0.1:8081` by
default. Override with `MODEL_ORIGIN` (for example
`MODEL_ORIGIN=http://127.0.0.1:8081`) and `MODEL` (default
`qwen3-1.7b`). The seller URL defaults to `http://127.0.0.1:8791`
(`SELLER_URL`).

The only configuration override is `X402_BOND_CONFIRM_ABOVE_USD=3`,
which the issue allows for MCP clients without elicitation. The RPC URL,
key path, allowlists, history path and all spending limits are used
exactly as printed by `demo.ts --serve`.

## Real output (local fork, 2026-12-09)

Framework `ai` 5.0.297, model `qwen3-1.7b` (Qwen3-1.7B-Q8_0, local
llama.cpp), Surfpool mainnet fork, seller
`Ev7hiDkim9Srz6zqKLihcpAkgtfn8YoDcF89c5HP1A9y`, buyer
`APSse8efsUdon4yP3HyCyaGky4vzvLvbd1eAwQSroUSM`.

### Scene 1 — no delivery

```
=== NO DELIVERY | input "no-deliver" ===
buyer balance before scene: 5000000 base units
MCP CALL wallet_status {}
MCP CALL bond_v2_quote {"url":"http://127.0.0.1:8791"}
MCP RESULT {"result":"ok","seller":"Ev7hiDkim9Srz6zqKLihcpAkgtfn8YoDcF89c5HP1A9y","price":"2.5 USDC","sellerBond":"0.5 USDC","depositNow":"0.2 USDC","balanceOnAccept":"2.3 USDC"}
MCP CALL bond_v2_start {"url":"http://127.0.0.1:8791","input":"no-deliver"}
MCP RESULT {"result":"opened","deal":"8P5NaS23q7J2RJHZNpQGvuYN1QepRW6ho6ND2odQLkD4","transaction":"3Rm2hTAMXphUtTNszVh2w1Pvjmr1g8ZJGU2s2jbEeAU8eaiHKF98ANPga1nK8ExPh8L1CGb37S9YCvqSoJ9F4vgn","deposit":"0.2 USDC","balanceOnAccept":"2.3 USDC"}
PASS buyer deposit locked at open: 5.000000 -> 4.800000 USDC (delta -0.200000)
PASS seller bond locked at open: 5.000000 -> 4.500000 USDC (delta -0.500000)
MCP CALL bond_v2_settle {"deal":"8P5NaS23q7J2RJHZNpQGvuYN1QepRW6ho6ND2odQLkD4"}
MCP RESULT {"result":"refused","reasons":["not settleable yet: the deadlines have not passed"]}
HARNESS fork clock advanced past deliver_by + grace {"deal":"8P5NaS23q7J2RJHZNpQGvuYN1QepRW6ho6ND2odQLkD4","clock":"1796815203","markDeadline":"1796815201"}
MCP CALL bond_v2_settle {"deal":"8P5NaS23q7J2RJHZNpQGvuYN1QepRW6ho6ND2odQLkD4"}
MCP RESULT {"result":"done","deal":"8P5NaS23q7J2RJHZNpQGvuYN1QepRW6ho6ND2odQLkD4","transaction":"4r3VR8EFvutR8TJotBkJKEuFhcSYYqzfJv5MPXCoXsokjB1ZzjiezVToAaiTX8umXy4DNHTvYL3yXfYFZSJ9jbUk","settledNow":true}
PASS deposit plus seller bond returned at settle: 4.800000 -> 5.500000 USDC (delta 0.700000)
PASS buyer net: 5.000000 -> 5.500000 USDC (delta 0.500000)
PASS seller net: 5.000000 -> 4.500000 USDC (delta -0.500000)
PASS deal account closed
MCP CALL wallet_status {}
SUMMARY **Buyer USDC Balances:**
- Before: 5.000000 USDC
- After open: 4.800000 USDC
- After settle: 5.500000 USDC

**Net Change:** +0.500000 USDC
PASS no delivery: all 6 model-generated MCP calls and on-chain checks passed
```

### Scene 2 — delivered and accepted

```
=== DELIVERED AND ACCEPTED | input "deliver this job" ===
buyer balance before scene: 5500000 base units
MCP CALL wallet_status {}
MCP CALL bond_v2_quote {"url":"http://127.0.0.1:8791"}
MCP RESULT {"result":"ok","seller":"Ev7hiDkim9Srz6zqKLihcpAkgtfn8YoDcF89c5HP1A9y","price":"2.5 USDC","sellerBond":"0.5 USDC","depositNow":"0.2 USDC","balanceOnAccept":"2.3 USDC"}
MCP CALL bond_v2_start {"url":"http://127.0.0.1:8791","input":"deliver this job"}
MCP RESULT {"result":"opened","deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD","transaction":"5aJVGMDTp1wa7GdK7VRgnw7ZjT1Skg6tieCQQiYBszeu1HKeBiHHnoiqnixVxgSpimr6CFvZ8qBRYsD68ihbG4LK","deposit":"0.2 USDC","balanceOnAccept":"2.3 USDC"}
PASS buyer deposit locked at open: 5.500000 -> 5.300000 USDC (delta -0.200000)
PASS seller bond locked at open: 4.500000 -> 4.000000 USDC (delta -0.500000)
MCP CALL bond_v2_result {"url":"http://127.0.0.1:8791","deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD"}
MCP RESULT {"result":"verified","deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD","work":"DELIVER THIS JOB","outputHash":"1158bccfae7f9e9fa5f2fea05d2521c0bccccdc8bfda97cb0dcd4f01e56768c3"}
MCP CALL bond_v2_accept {"url":"http://127.0.0.1:8791","deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD"}
MCP RESULT {"result":"accepted","deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD","transaction":"5dqdgKYD1kuCj3tr18UMi32T3anp9BvodkZc6Y628ipM7Qy7tcmqkQAioBRTJ5ficKQ21XxchPcekdXqbLPXXeD7","balancePaid":"2.3 USDC"}
MCP CALL bond_v2_settle {"deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD"}
MCP RESULT {"result":"done","deal":"8CYBTfQDnooQzekbMp8tiDmoWqvmJwxfJStYAxPxNwMD","transaction":"33LCtzJG8Za3YRHHhK1UWsjRsDrZn4ds5nhiYdWccfK57bGkqJNa1moTe74CHco2dM4FzysYhaQwe18QPD9PxSRc"}
PASS buyer net: 5.500000 -> 3.000000 USDC (delta -2.500000)
PASS seller net: 4.500000 -> 7.000000 USDC (delta 2.500000)
PASS deal account closed
MCP CALL wallet_status {}
SUMMARY - **Before open**: 5.500000 USDC
- **After open**: 5.300000 USDC
- **After settle**: 3.000000 USDC
- **Net change**: -2.500000 USDC
PASS delivered: all 7 model-generated MCP calls and on-chain checks passed

ALL CHECKS PASSED (both real model runs; local fork only)
```

## Files

- `src/index.ts` — the agent: MCP client, harness validation, clock
  advance, both scenes.
- `src/scene.ts` — the two stage sequences and the tool builder (all six
  Bond v2 tools plus `wallet_status`, MCP schemas passed through
  unchanged, no forced tool choice).
- `src/local.ts` — loopback-only URL check and exact USDC base-unit
  balance helpers.
- `src/local.check.ts` — offline tests (`npm test`): URL allowlist, exact
  balance math, stage sequences, tool set completeness.

## Notes

- Local CPU inference is slow: the first step processes ~2,000 prompt
  tokens uncached (~60 s), and the model occasionally retries a call with
  a wrong argument (for example appending `/quote` to the seller URL) and
  self-corrects from the harness error. The per-phase timeout is 15
  minutes for that reason.
- `wallet_status` results are trimmed to address + balances before they
  enter the model conversation: the full payload is ~1,000 tokens and
  overflows the local model's 4,096-token context. The harness reads the
  exact balances straight from MCP for its checks.
