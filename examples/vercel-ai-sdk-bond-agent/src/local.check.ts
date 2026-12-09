import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDelta, localUrl, usdc, usd } from './local.js';
import {
  SCENE_EXPECTED,
  SCENE_STAGES,
  SCENE_TOOLS,
  buildSceneTools,
  type McpToolDef,
} from './scene.js';

test('only loopback HTTP origins can reach the fork or seller', () => {
  for (const value of ['http://127.0.0.1:8899', 'http://localhost:8791', 'http://[::1]:8899']) {
    assert.equal(localUrl(value).protocol, 'http:');
  }
  for (const value of [
    'https://api.mainnet-beta.solana.com',
    'http://example.com',
    'http://127.0.0.1.example.com',
    'file:///tmp/key',
    'http://user:pass@localhost',
    'http://localhost/paid',
    'http://localhost?rpc=mainnet',
  ]) {
    assert.throws(() => localUrl(value));
  }
});

test('balance checks use exact USDC base units and reject missing data', () => {
  assert.equal(usdc('5 USDC'), 5_000_000n);
  assert.equal(usdc('0.000001 USDC'), 1n);
  assert.equal(usd(-200_000n), '-0.200000');
  assert.throws(() => usdc(undefined));
  assert.throws(() => usdc('1.0000001 USDC'));
  assert.throws(() => checkDelta(5_000_000n, 5_500_001n, 500_000n, 'wrong balance'));
});

test('scenes cover both runs with the exact protocol order', () => {
  assert.deepEqual(SCENE_STAGES['no-deliver'], [
    'wallet_status',
    'bond_v2_quote',
    'bond_v2_start',
    'bond_v2_settle',
    'bond_v2_settle',
    'wallet_status',
  ]);
  assert.deepEqual(SCENE_EXPECTED['no-deliver'], [null, 'ok', 'opened', 'refused', 'done', null]);
  assert.deepEqual(SCENE_STAGES.delivered, [
    'wallet_status',
    'bond_v2_quote',
    'bond_v2_start',
    'bond_v2_result',
    'bond_v2_accept',
    'bond_v2_settle',
    'wallet_status',
  ]);
  assert.deepEqual(SCENE_EXPECTED.delivered, [
    null,
    'ok',
    'opened',
    'verified',
    'accepted',
    'done',
    null,
  ]);
});

const names = [...SCENE_TOOLS, 'send_payment'];
const listedTools: McpToolDef[] = names.map((name) => ({
  name,
  description: name,
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string' },
      input: { type: 'string' },
      deal: { type: 'string' },
    },
  },
}));

test('all six scene tools are exposed with the MCP server schemas unchanged', async () => {
  const original = structuredClone(listedTools);
  const seen: string[] = [];
  const tools = buildSceneTools(listedTools, async (name) => {
    seen.push(name);
    return { result: 'ok' };
  });
  assert.deepEqual(Object.keys(tools).sort(), [...SCENE_TOOLS].sort());
  // Every tool must be callable through its execute function.
  for (const name of SCENE_TOOLS) {
    const out = await tools[name].execute?.({}, { toolCallId: 'test-call', messages: [] });
    assert.equal((out as { result?: string }).result, 'ok');
  }
  assert.deepEqual(seen.sort(), [...SCENE_TOOLS].sort());
  assert.deepEqual(listedTools, original, 'Do not mutate MCP schemas shared with other runs.');
});

test('an incomplete MCP tool set fails before model inference', () => {
  assert.throws(
    () =>
      buildSceneTools(
        listedTools.filter((t) => t.name !== 'bond_v2_accept'),
        async () => ({ result: 'ok' }),
      ),
    /MCP server must expose bond_v2_accept/,
  );
});
