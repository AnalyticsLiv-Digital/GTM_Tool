"use client";

import { useEffect, useRef, useState } from "react";

type CheckResult = {
  passed: boolean;
  severity: string;
  title: string;
  description?: string;
  recommendation?: string;
};
type HealthReport = { results: CheckResult[]; score: number };

export default function ClaudeAuditButton({
  healthReport,
  clearAfterMs = 10 * 60 * 1000, // result clears after 10 minutes
}: {
  healthReport: HealthReport | null;
  clearAfterMs?: number;
}) {
  const [show, setShow] = useState(false);
  const [claudeNotice, setClaudeNotice] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const failed = healthReport?.results.filter((r) => !r.passed) ?? [];
  const passed = healthReport?.results.filter((r) => r.passed) ?? [];
  const critical = failed.filter((r) => r.severity === "HIGH");
  const warnings = failed.filter((r) => r.severity !== "HIGH");

  function runAudit() {
    if (!healthReport) return;
    setShow(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShow(false), clearAfterMs);
  }

  async function askClaude() {
    if (!healthReport) return;
    window.open("https://claude.ai/new", "_blank", "noopener");
    setClaudeNotice(true);
  }

  const List = ({ items }: { items: CheckResult[] }) =>
    items.length ? (
      <ul>
        {items.map((r, i) => (
          <li key={i} style={{ marginBottom: 6 }}>
            <strong>{r.title}</strong>
            {(r.recommendation || r.description) && (
              <div style={{ opacity: 0.8 }}>{r.recommendation || r.description}</div>
            )}
          </li>
        ))}
      </ul>
    ) : (
      <p>None found.</p>
    );

  return (
    <div>
      <button type="button" onClick={runAudit} disabled={!healthReport}>
        Claude AI Audit
      </button>
      {!healthReport && (
        <p style={{ fontSize: 13, opacity: 0.7 }}>Run the health check first.</p>
      )}

      {show && healthReport && (
        <div style={{ marginTop: 16 }}>
          <h3>Audit result (score {healthReport.score}%)</h3>
          <h4>Critical issues</h4>
          <List items={critical} />
          <h4>Warnings and cleanup</h4>
          <List items={warnings} />
          <h4>What is working well</h4>
          {passed.length ? (
            <ul>{passed.slice(0, 8).map((r, i) => <li key={i}>{r.title}</li>)}</ul>
          ) : <p>Nothing passed yet.</p>}
          <h4>What to do next</h4>
          <p>Fix the critical issues first, then the warnings. Re-run the health check and test in Preview Mode before publishing.</p>

          <button type="button" onClick={askClaude}>
            Get a deeper review from Claude
          </button>
          {claudeNotice && (
            <p style={{ fontSize: 13 }}>
              Claude opened in a new tab. Nothing was copied to your clipboard.
            </p>
          )}
          <button type="button" onClick={() => setShow(false)}>Clear</button>
          <p style={{ fontSize: 12, opacity: 0.7 }}>Not saved. Clears automatically.</p>
        </div>
      )}
    </div>
  );
} 