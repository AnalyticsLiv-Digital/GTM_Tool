"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaudeHealthReport } from "@/lib/healthcheck/claudeAudit";

type Target = { accountId: string; containerId: string; workspaceId: string };

type Job = {
  id: string;
  status: "running" | "done" | "failed";
  stage: string;
  report?: ClaudeHealthReport;
  code?: string;
  error?: string;
  createdAt: string;
};

type AuditState = {
  /** Workspace this state belongs to; anything for another workspace is ignored. */
  key: string;
  job: Job | null;
  /** Last finished report, kept on screen while a new run is in progress. */
  report: ClaudeHealthReport | null;
  reportAt: number | null;
  error: string | null;
};

const EMPTY: AuditState = { key: "", job: null, report: null, reportAt: null, error: null };
const URL = "/api/auth/healthcheck/claude-run";
const POLL_MS = 3000;
const KEY_PROBLEMS = ["no_key", "invalid_key", "quota"];

function withJob(previous: AuditState, key: string, job: Job | null): AuditState {
  const base = previous.key === key ? previous : { ...EMPTY, key };
  if (!job) return { ...base, job: null };
  return {
    ...base,
    job,
    error: job.status === "failed" ? (job.error ?? "The audit failed.") : null,
    ...(job.status === "done" && job.report ? { report: job.report, reportAt: Date.parse(job.createdAt) } : {}),
  };
}

async function fetchLatest(target: Target): Promise<Job | null> {
  const res = await fetch(`${URL}?${new URLSearchParams(target)}`, { cache: "no-store" });
  const data = (await res.json()) as { success?: boolean; job?: Job | null; error?: string };
  if (!res.ok || !data.success) throw new Error(data.error || "Could not read the audit status.");
  return data.job ?? null;
}

/**
 * Background HealthCheck with the user's Claude key. The job lives on the server,
 * so the result is picked up again after a refresh or page switch.
 */
export function useClaudeAudit(options: {
  accountId?: string | null;
  containerId?: string | null;
  workspaceId?: string | null;
  enabled: boolean;
  onKeyProblem: (message: string) => void;
}) {
  const { accountId, containerId, workspaceId, enabled, onKeyProblem } = options;
  const key = enabled && accountId && containerId && workspaceId ? `${accountId}/${containerId}/${workspaceId}` : "";

  const [state, setState] = useState<AuditState>(EMPTY);
  const [startingKey, setStartingKey] = useState("");
  const keyProblemRef = useRef(onKeyProblem);
  useEffect(() => {
    keyProblemRef.current = onKeyProblem;
  });

  const current = key && state.key === key ? state : EMPTY;
  const runningId = current.job?.status === "running" ? current.job.id : null;

  // Restore the latest result when the page opens or the workspace changes.
  useEffect(() => {
    if (!key) return;
    let active = true;
    const [a, c, w] = key.split("/");
    fetchLatest({ accountId: a, containerId: c, workspaceId: w })
      .then((job) => {
        // A run started in the meantime is newer than this answer.
        if (active) setState((prev) => (prev.key === key && prev.job ? prev : withJob(prev, key, job)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [key]);

  // Poll while a job is running.
  useEffect(() => {
    if (!key || !runningId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const [a, c, w] = key.split("/");
    const poll = async () => {
      try {
        const job = await fetchLatest({ accountId: a, containerId: c, workspaceId: w });
        if (!active) return;
        setState((prev) => withJob(prev, key, job));
        if (job?.status === "failed" && KEY_PROBLEMS.includes(job.code ?? "")) {
          keyProblemRef.current(job.error ?? "Check your Claude key.");
        }
        if (job?.status !== "running") return;
      } catch {
        // Temporary network or server problem: keep polling.
      }
      if (active) timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, runningId]);

  const start = useCallback(async (target: Target) => {
    const targetKey = `${target.accountId}/${target.containerId}/${target.workspaceId}`;
    setStartingKey(targetKey);
    const showError = (message: string) =>
      setState((prev) => ({ ...(prev.key === targetKey ? prev : { ...EMPTY, key: targetKey }), error: message }));
    try {
      const res = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; job?: Job; code?: string; error?: string }
        | null;
      if (!res.ok || !data?.job) {
        const message = data?.error || `Could not start the audit (${res.status}).`;
        showError(message);
        if (KEY_PROBLEMS.includes(data?.code ?? "")) keyProblemRef.current(message);
        return;
      }
      const job = data.job;
      setState((prev) => withJob(prev, targetKey, job));
    } catch (error) {
      showError(error instanceof Error ? error.message : "Could not start the audit.");
    } finally {
      setStartingKey("");
    }
  }, []);

  return {
    report: current.report,
    reportAt: current.reportAt,
    error: current.error,
    running: Boolean(runningId) || (key !== "" && startingKey === key),
    stage: runningId ? (current.job?.stage ?? "") : "Starting the audit",
    start,
  };
}
