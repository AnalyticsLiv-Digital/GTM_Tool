/** Used until a user picks another model. Override per deployment with CLAUDE_BYOK_MODEL. */
export const DEFAULT_CLAUDE_MODEL = process.env.CLAUDE_BYOK_MODEL?.trim() || "claude-opus-5-5";

export type ClaudeModelOption = { id: string; name: string };
