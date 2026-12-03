import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { classifyAnthropicError } from "@/lib/anthropicError";
import { clearAnthropicKeyCookie } from "@/lib/anthropicKeyCookie";
import { DEFAULT_CLAUDE_MODEL, type ClaudeModelOption } from "@/lib/claudeModels";
import { assertSameOrigin } from "@/lib/csrf";
import { rateLimit } from "@/lib/rateLimit";
import { getSessionUser } from "@/lib/sessionUser";
import {
  deleteClaudeSettings,
  getClaudeSettings,
  saveClaudeKey,
  saveClaudeModel,
} from "@/lib/userClaudeSettings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const unauthorized = () =>
  NextResponse.json({ connected: false, code: "unauthorized", error: "Please sign in again." }, { status: 401 });
const forbidden = () => NextResponse.json({ connected: false, error: "Forbidden" }, { status: 403 });

function serverError(error: unknown) {
  console.error("[claude-key]", error instanceof Error ? error.message : error);
  return NextResponse.json({ connected: false, error: "Could not access your Claude settings." }, { status: 500 });
}

function anthropicFailure(error: unknown) {
  const failure = classifyAnthropicError(error);
  return NextResponse.json({ connected: false, code: failure.code, error: failure.message }, { status: failure.status });
}

/** Models this key can use that support the structured output the audit needs. Token-free call. */
async function listModels(apiKey: string): Promise<ClaudeModelOption[]> {
  const models: ClaudeModelOption[] = [];
  for await (const model of new Anthropic({ apiKey }).models.list({ limit: 100 })) {
    if (model.capabilities && !model.capabilities.structured_outputs.supported) continue;
    models.push({ id: model.id, name: model.display_name });
  }
  return models;
}

function pickModel(models: ClaudeModelOption[], wanted?: string): string {
  const ids = models.map((m) => m.id);
  if (wanted && ids.includes(wanted)) return wanted;
  return ids.includes(DEFAULT_CLAUDE_MODEL) ? DEFAULT_CLAUDE_MODEL : (ids[0] ?? DEFAULT_CLAUDE_MODEL);
}

// Status of the signed-in user's saved key. The key itself is never returned.
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();

    const settings = await getClaudeSettings(user.id);
    if (!settings) return NextResponse.json({ hasKey: false, connected: false, code: "no_key" });

    const saved = { hasKey: true, last4: settings.last4, model: settings.model };
    if (!settings.apiKey) {
      return NextResponse.json({
        ...saved,
        connected: false,
        code: "invalid_key",
        error: "Your saved key can no longer be read. Enter it again.",
      });
    }

    try {
      const models = await listModels(settings.apiKey);
      return NextResponse.json({ ...saved, connected: true, models });
    } catch (error) {
      const failure = classifyAnthropicError(error);
      return NextResponse.json({ ...saved, connected: false, code: failure.code, error: failure.message });
    }
  } catch (error) {
    return serverError(error);
  }
}

// Verify a new key with Anthropic BEFORE storing it.
export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return forbidden();
    const user = await getSessionUser();
    if (!user) return unauthorized();
    if (!rateLimit(`claude-key:${user.id}`, 10, 60_000)) {
      return NextResponse.json({ connected: false, error: "Too many attempts. Try again in a minute." }, { status: 429 });
    }

    const apiKey = req.headers.get("x-anthropic-key")?.trim();
    if (!apiKey) {
      return NextResponse.json({ connected: false, code: "no_key", error: "Missing API key." }, { status: 400 });
    }
    const body = (await req.json().catch(() => null)) as { model?: unknown } | null;
    const wanted = typeof body?.model === "string" ? body.model : undefined;

    let models: ClaudeModelOption[];
    try {
      models = await listModels(apiKey);
    } catch (error) {
      return anthropicFailure(error);
    }

    const model = pickModel(models, wanted);
    await saveClaudeKey(user.id, apiKey, model);

    const response = NextResponse.json({ hasKey: true, connected: true, last4: apiKey.slice(-4), model, models });
    clearAnthropicKeyCookie(response); // expire the older cookie-based copy, if any
    return response;
  } catch (error) {
    return serverError(error);
  }
}

// Change the model used for this user's audits.
export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return forbidden();
    const user = await getSessionUser();
    if (!user) return unauthorized();

    const body = (await req.json().catch(() => null)) as { model?: unknown } | null;
    const model = typeof body?.model === "string" ? body.model.trim() : "";
    const settings = await getClaudeSettings(user.id);
    if (!settings?.apiKey) {
      return NextResponse.json({ error: "Connect your Claude key first." }, { status: 400 });
    }

    let models: ClaudeModelOption[];
    try {
      models = await listModels(settings.apiKey);
    } catch (error) {
      return anthropicFailure(error);
    }
    if (!models.some((m) => m.id === model)) {
      return NextResponse.json({ error: "That model is not available for your key." }, { status: 400 });
    }

    await saveClaudeModel(user.id, model);
    return NextResponse.json({ model });
  } catch (error) {
    return serverError(error);
  }
}

// Remove the saved key.
export async function DELETE(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return forbidden();
    const user = await getSessionUser();
    if (!user) return unauthorized();

    await deleteClaudeSettings(user.id);
    const response = NextResponse.json({ hasKey: false, connected: false, code: "no_key" });
    clearAnthropicKeyCookie(response);
    return response;
  } catch (error) {
    return serverError(error);
  }
}
