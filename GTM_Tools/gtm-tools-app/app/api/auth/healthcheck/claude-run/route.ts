import { after, NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { classifyAnthropicError } from "@/lib/anthropicError";
import { assertSameOrigin } from "@/lib/csrf";
import { getValidGoogleAccessToken } from "@/lib/googleAuth";
import { exportGtmContainer, GtmExportError } from "@/lib/gtm/exportContainer";
import { accountIdField, containerIdField, workspaceIdField } from "@/lib/gtm/schemas";
import { ClaudeAuditError, runClaudeAudit } from "@/lib/healthcheck/claudeAudit";
import {
  createAuditJob,
  finishAuditJob,
  getLatestAuditJob,
  updateAuditJob,
  type AuditJob,
  type AuditTarget,
} from "@/lib/healthcheck/claudeJobs";
import { rateLimit } from "@/lib/rateLimit";
import { getSessionUser } from "@/lib/sessionUser";
import { getClaudeSettings } from "@/lib/userClaudeSettings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Covers the background work scheduled with after(). The hosting plan must allow it. */
export const maxDuration = 300;

// Stop a little before the platform limit so the job is recorded as failed, not left hanging.
const AUDIT_TIMEOUT_MS = 280_000;
const HEARTBEAT_MS = 15_000;

const fail = (status: number, code: string, error: string) =>
  NextResponse.json({ success: false, code, error }, { status });

function parseTarget(value: unknown): AuditTarget | null {
  const v = (value ?? {}) as Record<string, unknown>;
  const accountId = accountIdField.safeParse(v.accountId);
  const containerId = containerIdField.safeParse(v.containerId);
  const workspaceId = workspaceIdField.safeParse(v.workspaceId);
  if (!accountId.success || !containerId.success || !workspaceId.success) return null;
  return { accountId: accountId.data, containerId: containerId.data, workspaceId: workspaceId.data };
}

const publicJob = ({ id, status, stage, model, report, code, error, createdAt }: AuditJob) => ({
  id, status, stage, model, report, code, error, createdAt,
});

function describeFailure(error: unknown, timedOut: boolean): { code: string; error: string } {
  if (timedOut) return { code: "timeout", error: "The audit took too long. Try a faster model." };
  if (error instanceof ClaudeAuditError) return { code: error.code, error: error.message };
  if (error instanceof GtmExportError) return { code: "export_failed", error: error.message };
  if (error instanceof Anthropic.APIError) {
    const failure = classifyAnthropicError(error);
    return { code: failure.code, error: failure.message };
  }
  return { code: "unknown", error: "The audit failed unexpectedly. Run HealthCheck again." };
}

// Start an audit with the signed-in user's own key. Returns at once; the work continues in the background.
export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail(403, "forbidden", "Forbidden");
    const user = await getSessionUser();
    if (!user) return fail(401, "unauthorized", "Please sign in again.");

    const target = parseTarget(await req.json().catch(() => null));
    if (!target) return fail(400, "missing_selection", "Select an account, container, and workspace first.");

    const settings = await getClaudeSettings(user.id);
    if (!settings) return fail(400, "no_key", "Connect your Claude API key first.");
    const { apiKey, model } = settings;
    if (!apiKey) return fail(400, "invalid_key", "Your saved key can no longer be read. Enter it again.");

    if (!rateLimit(`claude-run:${user.id}`, 20, 60 * 60 * 1000)) {
      return fail(429, "too_many_runs", "Too many audits started. Try again later.");
    }

    // Read while the request is open: a refreshed token has to be written back as a cookie.
    const accessToken = await getValidGoogleAccessToken().catch(() => null);
    if (!accessToken) return fail(401, "google_auth", "Your Google session expired. Sign in with Google again.");

    const { job, created } = await createAuditJob(user.id, target, model);

    if (created) {
      after(async () => {
        const heartbeat = setInterval(() => void updateAuditJob(job.id).catch(() => {}), HEARTBEAT_MS);
        const signal = AbortSignal.timeout(AUDIT_TIMEOUT_MS);
        try {
          const exported = await exportGtmContainer({ ...target, source: "workspace", accessToken });
          const report = await runClaudeAudit({
            apiKey,
            model,
            data: exported.data,
            warnings: exported.warnings,
            signal,
            onStage: (stage) => updateAuditJob(job.id, { stage }),
          });
          await finishAuditJob(job.id, { report });
        } catch (error) {
          console.error("[claude-run] Audit failed:", error instanceof Error ? error.message : error);
          await finishAuditJob(job.id, describeFailure(error, signal.aborted));
        } finally {
          clearInterval(heartbeat);
        }
      });
    }

    return NextResponse.json({ success: true, job: publicJob(job) }, { status: 202 });
  } catch (error) {
    console.error("[claude-run]", error instanceof Error ? error.message : error);
    return fail(500, "unknown", "Could not start the audit.");
  }
}

// Latest audit of the signed-in user for one workspace.
export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return fail(401, "unauthorized", "Please sign in again.");

    const target = parseTarget(Object.fromEntries(req.nextUrl.searchParams));
    if (!target) return fail(400, "missing_selection", "Select an account, container, and workspace first.");

    const job = await getLatestAuditJob(user.id, target);
    return NextResponse.json(
      { success: true, job: job ? publicJob(job) : null },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[claude-run]", error instanceof Error ? error.message : error);
    return fail(500, "unknown", "Could not read the audit status.");
  }
}
