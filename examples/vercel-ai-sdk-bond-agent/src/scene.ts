import assert from 'node:assert/strict';
import { jsonSchema, tool, type Tool } from 'ai';

export type SceneKind = 'no-deliver' | 'delivered';

// The model chooses every tool call and argument itself from these six tools.
// The harness only enforces the protocol order below (fail-closed): a call that
// does not match the current stage is rejected before it reaches MCP.
export const SCENE_TOOLS = [
  'wallet_status',
  'bond_v2_quote',
  'bond_v2_start',
  'bond_v2_result',
  'bond_v2_accept',
  'bond_v2_settle',
] as const;

export type SceneToolName = (typeof SCENE_TOOLS)[number];

export const SCENE_STAGES: Record<SceneKind, SceneToolName[]> = {
  'no-deliver': [
    'wallet_status',
    'bond_v2_quote',
    'bond_v2_start',
    'bond_v2_settle',
    'bond_v2_settle',
    'wallet_status',
  ],
  delivered: [
    'wallet_status',
    'bond_v2_quote',
    'bond_v2_start',
    'bond_v2_result',
    'bond_v2_accept',
    'bond_v2_settle',
    'wallet_status',
  ],
};

// Expected `result` field of each stage's MCP reply, or null when the tool
// returns no result field to check (wallet_status).
export const SCENE_EXPECTED: Record<SceneKind, (string | null)[]> = {
  'no-deliver': [null, 'ok', 'opened', 'refused', 'done', null],
  delivered: [null, 'ok', 'opened', 'verified', 'accepted', 'done', null],
};

export type McpToolDef = {
  name: string;
  description?: string;
  inputSchema: { type: 'object'; properties?: Record<string, unknown>; [key: string]: unknown };
};

// Build the six Vercel AI SDK tools from the MCP server's own schemas.
// The schemas are passed through unchanged: no forced tool choice, no
// const-bound arguments, no added or removed tools. `execute` is supplied by
// the caller (index.ts validates the call, runs it over MCP, and checks the
// on-chain result); this module only guarantees the tool set is complete.
export function buildSceneTools(
  listed: McpToolDef[],
  execute: (name: SceneToolName, args: Record<string, unknown>) => Promise<Record<string, unknown>>,
): Record<SceneToolName, Tool> {
  const tools = {} as Record<SceneToolName, Tool>;
  for (const name of SCENE_TOOLS) {
    const def = listed.find((item) => item.name === name);
    assert(def, `MCP server must expose ${name}`);
    tools[name] = tool({
      description: def.description ?? name,
      inputSchema: jsonSchema(def.inputSchema as never),
      execute: async (args: unknown) =>
        execute(name, (args ?? {}) as Record<string, unknown>),
    });
  }
  return tools;
}
