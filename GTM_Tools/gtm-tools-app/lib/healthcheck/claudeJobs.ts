import { randomUUID } from "node:crypto";
import { MongoServerError } from "mongodb";
import { getDb } from "@/lib/db";
import type { ClaudeHealthReport } from "@/lib/healthcheck/claudeAudit";

export type AuditTarget = { accountId: string; containerId: string; workspaceId: string };

export type AuditJob = AuditTarget & {
  id: string;
  userId: string;
  status: "running" | "done" | "failed";
  /** Present only while running; backs the one-active-job-per-workspace index. */
  active?: true;
  stage: string;
  model: string;
  report?: ClaudeHealthReport;
  code?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
};

const KEEP_SECONDS = 24 * 60 * 60;
/** A running job sends a heartbeat; silence this long means the server stopped it. */
const STALE_MS = 90_000;

let indexesReady: Promise<unknown> | null = null;

async function collection() {
  const col = (await getDb()).collection<AuditJob>("claude_audit_jobs");
  indexesReady ??= Promise.all([
    col.createIndex({ createdAt: 1 }, { expireAfterSeconds: KEEP_SECONDS }),
    col.createIndex({ id: 1 }, { unique: true }),
    col.createIndex(
      { userId: 1, containerId: 1, workspaceId: 1 },
      { unique: true, partialFilterExpression: { active: true } }
    ),
  ]).catch((error) => {
    indexesReady = null;
    throw error;
  });
  await indexesReady;
  return col;
}

async function failStaleJobs(userId: string) {
  await (await collection()).updateMany(
    { userId, status: "running", updatedAt: { $lt: new Date(Date.now() - STALE_MS) } },
    {
      $set: { status: "failed", code: "interrupted", error: "The audit was interrupted on the server. Run HealthCheck again." },
      $unset: { active: "" },
    }
  );
}

/** Creates a job, or returns the one already running for this user and workspace. */
export async function createAuditJob(userId: string, target: AuditTarget, model: string) {
  await failStaleJobs(userId);
  const col = await collection();
  const now = new Date();
  const job: AuditJob = {
    ...target,
    id: randomUUID(),
    userId,
    model,
    status: "running",
    active: true,
    stage: "Loading the container",
    createdAt: now,
    updatedAt: now,
  };
  try {
    await col.insertOne({ ...job });
    return { job, created: true };
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    const running = await col.findOne({ userId, ...target, active: true }, { projection: { _id: 0 } });
    if (!running) throw error;
    return { job: running, created: false };
  }
}

/** Latest job of this user for a workspace. Always filtered by userId. */
export async function getLatestAuditJob(userId: string, target: AuditTarget): Promise<AuditJob | null> {
  await failStaleJobs(userId);
  return (await collection()).findOne({ userId, ...target }, { sort: { createdAt: -1 }, projection: { _id: 0 } });
}

export async function updateAuditJob(id: string, changes: Partial<Pick<AuditJob, "stage">> = {}) {
  await (await collection()).updateOne({ id, status: "running" }, { $set: { ...changes, updatedAt: new Date() } });
}

export async function finishAuditJob(
  id: string,
  outcome: { report: ClaudeHealthReport } | { code: string; error: string }
) {
  await (await collection()).updateOne(
    { id },
    {
      $set: { ...outcome, status: "report" in outcome ? "done" : "failed", updatedAt: new Date() },
      $unset: { active: "" },
    }
  );
}
