// "use client";

// import {
//   CheckCircle,
//   ShieldCheck,
//   Zap,
//   BarChart3,
//   FileText,
//   XCircle,
//   AlertTriangle,
//   Download,
//   RefreshCw,
//   ExternalLink,
//   Loader2,
//   ChevronDown,
//   ChevronRight,
// } from "lucide-react";

// import jsPDF from "jspdf";
// import autoTable from "jspdf-autotable";
// import { createPortal } from "react-dom";
// import {
//   useEffect,
//   useRef,
//   useState,
//   type ReactNode,
//   type MouseEvent as ReactMouseEvent,
//   type FocusEvent as ReactFocusEvent,
// } from "react";

// import type { AffectedItem, HealthCheckResult } from "@/lib/healthcheck/types";
// import { useDashboardStore } from "@/app/store/useDashboardStore";


// type HealthCheckCounts = { tags: number; triggers: number; variables: number };
// type GtmResourceType = "tags" | "triggers" | "variables";
// type GtmSelection = {
//   accountId?: string | null;
//   containerId?: string | null;
//   workspaceId?: string | null;
// };
// type GtmAffectedItem = AffectedItem & {
//   path?: string;
//   detail?: string;
//   editUrl?: string;
//   /** Link GTM's API returns for the item. Used first when present. */
//   tagManagerUrl?: string;
//   tagId?: string | number;
//   triggerId?: string | number;
//   variableId?: string | number;
// };
// type HealthCheckAsset = {
//   item: GtmAffectedItem;
//   resourceType: GtmResourceType;
//   id: string | null;
// };
// type HealthCheckFixHandler = (
//   rule: HealthCheckResult,
//   selectedAssets?: HealthCheckAsset[]
// ) => Promise<string>;

// type HealthCheckReport = {
//   score: number;
//   passedCount: number;
//   failedCount: number;
//   counts?: HealthCheckCounts;
//   results: HealthCheckResult[];
// };

// type HealthCheckApiResponse = {
//   success?: boolean;
//   healthReport?: unknown;
//   report?: unknown;
//   results?: HealthCheckResult[];
//   score?: number;
//   scoreReliable?: boolean;
//   scoreLabel?: string;
//   passedCount?: number;
//   failedCount?: number;
//   counts?: {
//     tags?: number;
//     triggers?: number;
//     variables?: number;
//   };
//   warnings?: string[];
//   error?: string;
//   details?: string;
// };

// /* =====================================================
//    HELPERS
// ===================================================== */

// function normalizeHealthReport(
//   data: HealthCheckApiResponse | null | undefined
// ): HealthCheckReport | null {
//   if (!data) return null;

//   const candidate =
//     data.healthReport ??
//     data.report ??
//     data;

//   if (!candidate || typeof candidate !== "object") {
//     return null;
//   }

//   const value = candidate as Partial<HealthCheckApiResponse> & Partial<HealthCheckReport>;

//   // Accept both nested and top-level results.
//   const results = Array.isArray(value.results)
//     ? value.results
//     : Array.isArray(data.results)
//       ? data.results
//       : [];

//   if (!Array.isArray(results)) return null;

//   return {
//     score: Number(value.score ?? data.score ?? 0),

//     passedCount: Number(
//       value.passedCount ??
//       data.passedCount ??
//       results.filter((r: HealthCheckResult) => r?.passed === true).length
//     ),

//     failedCount: Number(
//       value.failedCount ??
//       data.failedCount ??
//       results.filter((r: HealthCheckResult) => r?.passed === false).length
//     ),

//     counts: value.counts ?? data.counts
//       ? {
//         tags: Number(
//           value.counts?.tags ?? data.counts?.tags ?? 0
//         ),
//         triggers: Number(
//           value.counts?.triggers ?? data.counts?.triggers ?? 0
//         ),
//         variables: Number(
//           value.counts?.variables ?? data.counts?.variables ?? 0
//         ),
//       }
//       : undefined,

//     results,
//   };
// }

// /** Every affected / unused item attached to one check. */
// function allAffected(r?: HealthCheckResult | null): AffectedItem[] {
//   if (!r) return [];
//   return [
//     ...(r.affectedTags ?? []),
//     ...(r.affectedTriggers ?? []),
//     ...(r.affectedVariables ?? []),
//     ...(r.unusedTags ?? []),
//     ...(r.unusedTriggers ?? []),
//     ...(r.unusedVariables ?? []),
//   ];
// }

// function getRuleAffectedAssets(
//   result: HealthCheckResult
// ): HealthCheckAsset[] {
//   const groups: { items: GtmAffectedItem[]; resourceType: GtmResourceType }[] = [
//     {
//       items: [
//         ...(result.affectedTags ?? []),
//         ...(result.unusedTags ?? []),
//         ...(result.pausedTags ?? []),
//       ],
//       resourceType: "tags",
//     },
//     {
//       items: [
//         ...(result.affectedTriggers ?? []),
//         ...(result.unusedTriggers ?? []),
//       ],
//       resourceType: "triggers",
//     },
//     {
//       items: [
//         ...(result.affectedVariables ?? []),
//         ...(result.unusedVariables ?? []),
//       ],
//       resourceType: "variables",
//     },
//   ];

//   const seen = new Set<string>();
//   return groups.flatMap(({ items, resourceType }) =>
//     items.map((item) => {
//       const id = getGtmResourceId(item, resourceType);
//       return { item, resourceType, id };
//     }).filter(({ item, id }) => {
//       const key = `${resourceType}:${id ?? itemName(item)}`;
//       if (seen.has(key)) return false;
//       seen.add(key);
//       return true;
//     })
//   );
// }

// function affectedItemCount(result: HealthCheckResult): number {
//   return allAffected(result).length;
// }

// function rowHasDetail(result: HealthCheckResult): boolean {
//   return Boolean(
//     result.recommendation ||
//     result.description ||
//     affectedItemCount(result) > 0
//   );
// }

// /* =====================================================
//    CLAUDE AUDIT RESULT
//    The text is written by Claude on the server (/api/healthcheck/audit).
// ===================================================== */

// const AUDIT_CLEAR_AFTER_MS = 10 * 60 * 1000; // result clears after 10 minutes

// /** Longest URL-encoded prompt put in the Claude link. Longer prompts are copied to the clipboard instead. */
// const CLAUDE_PREFILL_MAX_ENCODED_LENGTH = 7500;

// /** Set NEXT_PUBLIC_ENABLE_IN_PAGE_AUDIT=true (and ANTHROPIC_API_KEY on the server) to show the in-page audit button. */
// const IN_PAGE_AUDIT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_IN_PAGE_AUDIT === "true";

// function ClaudeResultPanel({
//   result,
//   onClear,
// }: {
//   result: string;
//   onClear: () => void;
// }) {
//   return (
//     <div className="mt-5 rounded-xl border border-line bg-card-hi p-5">
//       <div className="flex items-start justify-between gap-4">
//         <div>
//           <h3 className="text-[15px] font-semibold text-fg">Claude audit</h3>
//           <p className="mt-1 text-[12px] text-muted">
//             Not saved. Clears automatically after 10 minutes.
//           </p>
//         </div>
//         <button
//           type="button"
//           onClick={onClear}
//           className="btn-secondary px-3! py-1.5! text-[11.5px]"
//         >
//           Clear
//         </button>
//       </div>
//       <div className="mt-4 whitespace-pre-wrap text-[13px] leading-relaxed text-fg">
//         {result}
//       </div>
//     </div>
//   );
// }

// async function fetchReport(ids: { accountId: string; containerId: string; workspaceId: string }): Promise<HealthCheckReport> {
//   const res = await fetch("/api/auth/healthcheck", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify(ids),
//   });
//   const data = (await res.json().catch(() => null)) as HealthCheckApiResponse | null;

//   if (!res.ok || data?.success === false) {
//     throw new Error(data?.error || `HealthCheck request failed (${res.status}).`);
//   }
//   const normalized = normalizeHealthReport(data);
//   if (!normalized) throw new Error("HealthCheck API returned an invalid report.");
//   return normalized;
// }

// function getSelectedIds() {
//   const s = useDashboardStore.getState();
//   if (!s.selectedAccountId || !s.selectedContainerId || !s.selectedWorkspaceId) return null;
//   return { accountId: s.selectedAccountId, containerId: s.selectedContainerId, workspaceId: s.selectedWorkspaceId };
// }

// /** UI-only hint set by the login callback. Google enforces the real limit:
//  *  a read-only token cannot edit or delete anything in GTM. */
// function isReadOnlyAccess(): boolean {
//   return (
//     typeof document !== "undefined" &&
//     document.cookie.split("; ").some((c) => c === "gtm_access=readonly")
//   );
// }

// /* =====================================================
//    PAGE
// ===================================================== */

// export default function HealthCheckPage() {
//   const store = useDashboardStore();

//   const [loading, setLoading] = useState(false);
//   const [claudeLoading, setClaudeLoading] = useState(false);
//   const [auditLoading, setAuditLoading] = useState(false);
//   const [report, setReport] = useState<HealthCheckReport | null>(null);
//   const [claudeNotice, setClaudeNotice] = useState<string | null>(null);
//   const [claudeError, setClaudeError] = useState<string | null>(null);
//   const [pageError, setPageError] = useState<string | null>(null);

//   /* Claude's audit result, shown in the UI and cleared automatically. */
//   const [claudeResult, setClaudeResult] = useState<string | null>(null);
//   const auditTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

//   useEffect(
//     () => () => {
//       if (auditTimer.current) clearTimeout(auditTimer.current);
//     },
//     []
//   );

//   const clearAudit = () => {
//     if (auditTimer.current) clearTimeout(auditTimer.current);
//     setClaudeResult(null);
//   };

//   /* ---------- RUN FUNCTIONAL HEALTH CHECK ---------- */

//   const handleRunHealthCheck = async () => {
//     setClaudeError(null);
//     setClaudeNotice(null);
//     setPageError(null);

//     const ids = getSelectedIds();
//     if (!ids) {
//       setPageError("Select an account, container, and workspace first.");
//       return;
//     }

//     try {
//       setLoading(true);
//       const normalized = await fetchReport(ids);
//       setReport(normalized);

//       /* A fresh scan means the previous Claude audit and notice are out of date. */
//       clearAudit();
//       setClaudeNotice(null);
//       setClaudeError(null);

//     } catch (error) {
//       console.error("[HealthCheck] Run failed:", error);

//       setClaudeError(
//         error instanceof Error
//           ? error.message
//           : "Something went wrong while running HealthCheck."
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   /* ---------- OPEN AUDIT IN CLAUDE.AI (NO API KEY REQUIRED) ---------- */

//   /**
//    * Opens Claude with the prompt already typed in the message box (claude.ai/new?q=...), so the user
//    * only presses Enter. Very long prompts do not fit in a link, so they are copied to the clipboard
//    * and the user pastes them. Returns a message that says what the user should do next.
//    */
//   const copyPromptAndOpenClaude = async (
//     prompt: string,
//     claudeTab: Window | null,
//     label = "prompt"
//   ): Promise<string> => {
//     let copied = false;
//     try {
//       await navigator.clipboard.writeText(prompt);
//       copied = true;
//     } catch (error) {
//       console.warn("Clipboard permission unavailable:", error);
//     }

//     const encoded = encodeURIComponent(prompt);
//     const canPrefill = encoded.length <= CLAUDE_PREFILL_MAX_ENCODED_LENGTH;
//     const url = canPrefill ? `https://claude.ai/new?q=${encoded}` : "https://claude.ai/new";

//     if (claudeTab) {
//       claudeTab.location.href = url;
//       claudeTab.focus();
//     } else {
//       window.open(url, "_blank", "noopener,noreferrer");
//     }

//     const message = canPrefill
//       ? copied
//         ? `Claude opened with the ${label} already typed in. Press Enter to send it. If the box is empty, press Ctrl+V (the ${label} is also copied).`
//         : `Claude opened with the ${label} already typed in. Press Enter to send it.`
//       : copied
//         ? `The ${label} is too long to fill in automatically, so it is copied. In Claude, click the message box, press Ctrl+V, then Enter.`
//         : `Claude opened, but the ${label} is too long to fill in automatically and the browser blocked copying. Copy it manually.`;

//     setClaudeNotice(message);
//     return message;
//   };

//   /* ---------- OPEN IN CLAUDE.AI (copies the prompt, opens a new tab; no API key) ---------- */

//   const buildClaudeAuditPrompt = (currentReport: HealthCheckReport) => {
//     const failed = currentReport.results.filter((rule) => !rule.passed);
//     const passed = currentReport.results.filter((rule) => rule.passed);

//     return [
//       "You are a senior Google Tag Manager (GTM) implementation and analytics auditor.",
//       "Analyze the actual rule-based HealthCheck report below. Do not invent tags, triggers, variables, issues, or metrics that are not present in the supplied data.",
//       "Prioritize critical/high-severity issues, explain business and measurement impact, and provide specific step-by-step remediation guidance.",
//       "For every failed rule, explain why it matters, identify the affected assets, and give a safe fix. Distinguish confirmed findings from recommendations or items that need manual validation.",
//       "Do not claim to access or modify the user's Google Tag Manager account. Do not recommend publishing without Preview Mode validation.",
//       "Return a structured audit with: Executive Summary, Overall Score, Critical/High Findings, Medium/Low Findings, Rule-by-Rule Analysis, Prioritized Fix Plan, Validation Checklist, and Final Recommendations.",
//       "\nHEALTHCHECK SUMMARY",
//       JSON.stringify({
//         score: currentReport.score,
//         passedCount: currentReport.passedCount,
//         failedCount: currentReport.failedCount,
//         counts: currentReport.counts ?? null,
//         totalRules: currentReport.results.length,
//       }, null, 2),
//       "\nFAILED RULES (PRIMARY AUDIT INPUT)",
//       JSON.stringify(failed, null, 2),
//       "\nPASSED RULES (CONTEXT; DO NOT REPORT THESE AS ISSUES)",
//       JSON.stringify(passed, null, 2),
//     ].join("\n\n");
//   };

//   const handleOpenInClaude = async () => {
//     if (claudeLoading || !store.selectedWorkspaceId) return;

//     // Open synchronously during the click so popup blockers do not block the tab.
//     const claudeTab = window.open("about:blank", "_blank");
//     setClaudeLoading(true);
//     setClaudeError(null);
//     setClaudeNotice(null);

//     try {
//       const ids = getSelectedIds();
//       if (!ids) throw new Error("Select an account, container, and workspace before opening the audit.");
//       const currentReport = report ?? await fetchReport(ids);
//       if (!report) setReport(currentReport);
//       await copyPromptAndOpenClaude(buildClaudeAuditPrompt(currentReport), claudeTab, "audit prompt");
//     } catch (error) {
//       if (claudeTab) claudeTab.close();
//       setClaudeError(error instanceof Error ? error.message : "Could not prepare the Claude audit prompt.");
//     } finally {
//       setClaudeLoading(false);
//     }
//   };

//   /* ---------- OPTIONAL: CLAUDE AUDIT SHOWN IN THE PAGE (needs ANTHROPIC_API_KEY on the server) ---------- */

//   const handleInPageAudit = async () => {
//     if (auditLoading || !store.selectedWorkspaceId) return;

//     setAuditLoading(true);
//     setClaudeError(null);
//     setClaudeNotice(null);
//     clearAudit();

//     try {
//       const ids = getSelectedIds();
//       if (!ids) throw new Error("Select an account, container, and workspace before running the audit.");
//       const currentReport = report ?? await fetchReport(ids);
//       if (!report) setReport(currentReport);

//       const res = await fetch("/api/healthcheck/audit", {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ healthReport: currentReport }),
//       });
//       const data = (await res.json().catch(() => null)) as
//         | { success?: boolean; reply?: string; error?: string }
//         | null;
//       if (!res.ok || !data?.success || !data.reply) {
//         throw new Error(
//           data?.error ||
//           `Claude could not complete the audit (the server answered ${res.status}${res.statusText ? " " + res.statusText : ""}). Check that /api/healthcheck/audit exists and is deployed.`
//         );
//       }

//       setClaudeResult(data.reply);
//       if (auditTimer.current) clearTimeout(auditTimer.current);
//       auditTimer.current = setTimeout(() => setClaudeResult(null), AUDIT_CLEAR_AFTER_MS);
//     } catch (error) {
//       setClaudeError(error instanceof Error ? error.message : "Could not run the Claude audit.");
//     } finally {
//       setAuditLoading(false);
//     }
//   };

//   const handleFixWithAI = async (
//     rule: HealthCheckResult,
//     selectedAssets?: HealthCheckAsset[]
//   ): Promise<string> => {
//     // Open the tab before any async GTM fetch to avoid popup blockers.
//     const claudeTab = window.open("about:blank", "_blank");
//     if (!report) {
//       if (claudeTab) claudeTab.close();
//       throw new Error("Run the health check before requesting an AI fix.");
//     }

//     const isCustomHtmlTryCatchRule = rule.id === "HC_HR_005";
//     const isLargeCustomHtmlRule = rule.id === "HC_MR_014";
//     const isCustomHtmlSourceRule =
//       isCustomHtmlTryCatchRule || isLargeCustomHtmlRule;
//     let prompt: string;

//     if (isCustomHtmlSourceRule) {
//       const selectedTags = (selectedAssets ?? []).filter(
//         (asset) => asset.resourceType === "tags"
//       );
//       if (selectedTags.length === 0) {
//         if (claudeTab) claudeTab.close();
//         throw new Error("Select at least one affected Custom HTML tag first.");
//       }

//       const { selectedAccountId, selectedContainerId, selectedWorkspaceId } =
//         useDashboardStore.getState();
//       if (!selectedAccountId || !selectedContainerId || !selectedWorkspaceId) {
//         if (claudeTab) claudeTab.close();
//         throw new Error("Select an account, container, and workspace first.");
//       }

//       const query = new URLSearchParams({
//         accountId: selectedAccountId,
//         containerId: selectedContainerId,
//         workspaceId: selectedWorkspaceId,
//       });

//       const tagsResponse = await fetch(`/api/auth/gtm/tags?${query}`);
//       const tagsData = (await tagsResponse.json().catch(() => null)) as | { tag?: unknown; error?: string } | null;
//       if (!tagsResponse.ok || !Array.isArray(tagsData?.tag)) {
//         if (claudeTab) claudeTab.close();
//         throw new Error(tagsData?.error || "Could not load Custom HTML from this GTM workspace.");
//       }

//       const workspaceTags = tagsData.tag.filter(
//         (tag): tag is GtmAffectedItem & {
//           type?: unknown;
//           parameter?: unknown;
//         } =>
//           typeof tag === "object" &&
//           tag !== null &&
//           !Array.isArray(tag) &&
//           "name" in tag &&
//           typeof tag.name === "string"
//       );
//       const htmlSources = selectedTags.map((asset) => {
//         const matchedTag = workspaceTags.find((tag) => {
//           if (tag.type !== "html") return false;
//           const tagId = getGtmResourceId(tag, "tags");
//           return asset.id
//             ? tagId === asset.id
//             : tag.name === itemName(asset.item);
//         });
//         if (!matchedTag) {
//           if (claudeTab) claudeTab.close();
//           throw new Error(
//             `Could not find the selected Custom HTML tag "${itemName(asset.item)}" in the current workspace.`
//           );
//         }

//         const parameters = Array.isArray(matchedTag.parameter) ? matchedTag.parameter : [];
//         const htmlParameter = parameters.find(
//           (parameter) =>
//             typeof parameter === "object" && parameter !== null && "key" in parameter && parameter.key === "html"
//         );
//         const html =
//           typeof htmlParameter === "object" &&
//             htmlParameter !== null &&
//             "value" in htmlParameter &&
//             typeof htmlParameter.value === "string"
//             ? htmlParameter.value
//             : "";
//         if (!html.trim()) {
//           if (claudeTab) claudeTab.close();
//           throw new Error(
//             `The selected tag "${itemName(asset.item)}" has no Custom HTML code.`
//           );
//         }
//         return { name: itemName(asset.item), html };
//       });

//       prompt = isCustomHtmlTryCatchRule
//         ? [
//           "Fix the selected Google Tag Manager Custom HTML code by adding safe, appropriate try/catch handling.",
//           "Return the complete corrected HTML for each selected tag, not a diff or general instructions.",
//           "Preserve the tag's existing behavior, markup, selectors, URLs, event names, and GTM variables. Do not invent missing business logic.",
//           "Wrap executable JavaScript in appropriate try/catch handling without silently swallowing errors; log caught errors with console.error.",
//           "Label each output with its exact tag name and provide one fenced html code block per tag. Do not make or claim to make changes to GTM.",
//           ...htmlSources.map(
//             ({ name, html }, index) =>
//               `Selected tag ${index + 1}: ${name}\nComplete original HTML:\n${html}`
//           ),
//         ].join("\n\n")
//         : [
//           "You are an expert Google Tag Manager and JavaScript performance engineer.",
//           "Optimize the selected large Google Tag Manager Custom HTML code.",
//           "Review the complete source and identify oversized or duplicated logic, unnecessary operations, performance bottlenecks, and maintainability problems.",
//           "Refactor carefully while preserving the tag's existing behavior and tracking functionality.",
//           "Preserve all dataLayer events, GTM variables, selectors, event listeners, tracking IDs, URLs, event names, consent behavior, and business logic.",
//           "Do not remove tracking functionality, change measurement destinations, invent missing business logic, or replace GTM variables with guessed values.",
//           "Use efficient, readable JavaScript and appropriate error handling. Avoid adding libraries or external dependencies unless absolutely necessary.",
//           "Return the COMPLETE optimized HTML for every selected tag, not a diff, summary, or partial snippet. Put each result in its own fenced html code block and label it with the exact GTM tag name.",
//           "After the code, briefly list the optimizations and any behavior that needs manual validation. Do not make or claim to make changes to GTM.",
//           ...htmlSources.map(
//             ({ name, html }, index) =>
//               `Selected tag ${index + 1}: ${name}\nComplete original HTML (preserve all required behavior):\n${html}`
//           ),
//         ].join("\n\n");
//     } else {
//       prompt = [
//         "Suggest a safe, specific way to fix this GTM health-check rule.",
//         "Do not make or claim to make changes to the GTM container.",
//         `Rule: ${rule.title}`,
//         `Description: ${rule.description}`,
//         `Rule recommendation: ${rule.recommendation || "None provided."}`,
//         `Affected items: ${allAffected(rule).map(itemName).join(", ") || "None listed."}`,
//       ].join("\n");
//     }

//     const completePrompt = [
//       "You are a senior Google Tag Manager implementation specialist. Review the following HealthCheck finding and provide a safe, practical remediation.",
//       "Do not claim to make changes to the GTM container. Explain any risks and how to validate the change in GTM Preview before publishing.",
//       `HealthCheck score: ${report.score}% (${report.passedCount} passed, ${report.failedCount} failed)`,
//       `Rule ID: ${rule.id}`,
//       `Rule title: ${rule.title}`,
//       `Severity: ${rule.severity}`,
//       `Description: ${rule.description || "Not provided."}`,
//       `Recommendation: ${rule.recommendation || "Not provided."}`,
//       `Affected items: ${allAffected(rule).map(itemName).join(", ") || "None listed."}`,
//       prompt,
//     ].join("\n\n");

//     let status: string;
//     try {
//       status = await copyPromptAndOpenClaude(completePrompt, claudeTab, "fix request");
//     } catch (error) {
//       if (claudeTab) claudeTab.close();
//       throw error;
//     }
//     return `${status} No GTM changes have been made.`;
//   };

//   /* ---------- FAILED / PASSED ---------- */

//   const failedChecks = report?.results?.filter((r) => !r.passed) ?? [];
//   const passedChecks = report?.results?.filter((r) => r.passed) ?? [];

//   /* ---------- PDF ---------- */

//   const handleDownloadPDF = () => {
//     if (!report) return;

//     const names = (list?: AffectedItem[]) =>
//       list?.map((item) => item.name).filter(Boolean).join(", ") || "-";

//     const doc = new jsPDF();

//     doc.setFontSize(18);
//     doc.text(
//       "GTM HealthCheck Report",
//       14,
//       18
//     );

//     doc.setFontSize(12);
//     doc.text(`Score: ${report.score}%`, 14, 30);
//     doc.text(`Passed Checks: ${report.passedCount}`, 14, 38);
//     doc.text(`Failed Checks: ${report.failedCount}`, 14, 46);

//     let currentY = 60;

//     if (failedChecks.length > 0) {
//       doc.setFontSize(14);
//       doc.text("Failed Checks", 14, currentY);
//       currentY += 6;

//       autoTable(doc, {
//         startY: currentY,
//         head: [["ID", "Title", "Severity", "Affected Items"]],
//         body: failedChecks.map((r) => [
//           r.id,
//           r.title,
//           r.severity,
//           `Tags: ${names(r.affectedTags)}\nTriggers: ${names(r.affectedTriggers)}\nVars: ${names(r.affectedVariables)}`,
//         ]),
//         styles: { fontSize: 9, cellPadding: 2 },
//         headStyles: { fontSize: 10 },
//       });

//       currentY =
//         ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
//           ?.finalY || currentY) + 12;
//     }

//     if (passedChecks.length > 0) {
//       doc.setFontSize(14);
//       doc.text("Passed Checks", 14, currentY);
//       currentY += 6;

//       autoTable(doc, {
//         startY: currentY,
//         head: [["ID", "Title"]],
//         body: passedChecks.map((r) => [r.id, r.title]),
//         styles: { fontSize: 10, cellPadding: 2 },
//         headStyles: { fontSize: 11 },
//       });
//     }

//     doc.save(
//       "GTM_HealthCheck_Report.pdf"
//     );
//   };

//   /* ---------- GRADE ---------- */

//   const grade = report ? (report.score >= 80 ? "A" : report.score >= 50 ? "B" : "C") : "";

//   const verdictColor =
//     report && report.score >= 80 ? "var(--success)" : report && report.score >= 50 ? "var(--warn)" : "var(--danger)";

//   /* ---------- RENDER ---------- */

//   return (
//     <div>
//       {/* HERO */}

//       {!report && (
//         <section className="relative max-w-4xl mx-auto py-16 text-center overflow-hidden">
//           <div className="absolute inset-0 grid-bg opacity-30" />
//           <div className="hero-glow" />

//           <div className="relative">
//             <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-accent mb-4">GTM HealthCheck</p>

//             <h2 className="text-[clamp(34px,5vw,52px)] font-semibold leading-[1.05] tracking-[-0.025em] text-fg">
//               Audit your tag manager,
//               <br />
//               <span className="text-accent accent-glow-text">in seconds</span>.
//             </h2>

//             <p className="mt-5 text-[15.5px] text-muted max-w-xl mx-auto leading-relaxed">
//               Find tracking issues, unused tags, duplicate triggers, broken variables, and performance bottlenecks with a complete container audit.
//             </p>

//             <div className="mt-9 flex justify-center gap-3 flex-wrap">
//               <button
//                 type="button"
//                 onClick={handleRunHealthCheck}
//                 disabled={loading || !store.selectedWorkspaceId}
//                 className="btn-primary px-5! py-2.5! disabled:opacity-50 disabled:cursor-not-allowed"
//               >
//                 {loading ? (
//                   <>
//                     <Loader2 size={14} className="animate-spin" />
//                     Running…
//                   </>
//                 ) : (
//                   <>
//                     <Zap size={14} />
//                     Run HealthCheck
//                   </>
//                 )}
//               </button>

//               <button
//                 type="button"
//                 onClick={handleOpenInClaude}
//                 disabled={claudeLoading || !store.selectedWorkspaceId}
//                 className="btn-secondary px-5! py-2.5! disabled:opacity-50 disabled:cursor-not-allowed"
//               >
//                 {claudeLoading ? (
//                   <>
//                     <Loader2 size={14} className="animate-spin" />
//                     Preparing…
//                   </>
//                 ) : (
//                   <>
//                     <ExternalLink size={14} />
//                     Open in Claude
//                   </>
//                 )}
//               </button>

//               {IN_PAGE_AUDIT_ENABLED && (
//                 <button
//                   type="button"
//                   onClick={handleInPageAudit}
//                   disabled={auditLoading || !store.selectedWorkspaceId}
//                   className="btn-secondary px-5! py-2.5! disabled:opacity-50 disabled:cursor-not-allowed"
//                 >
//                   {auditLoading ? (
//                     <>
//                       <Loader2 size={14} className="animate-spin" />
//                       Claude is auditing…
//                     </>
//                   ) : (
//                     "Claude AI Audit"
//                   )}
//                 </button>
//               )}
//             </div>

//             {!store.selectedWorkspaceId && (
//               <p className="mt-4 text-[12.5px] text-(--warn)">Select a workspace before running the audit.</p>
//             )}

//             {pageError && (
//               <div className="mt-5 px-4 py-3 rounded-lg border border-(--danger)/25 bg-(--danger)/8 text-(--danger) text-[13px]">
//                 {pageError}
//               </div>
//             )}

//             {claudeError && (
//               <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
//                 <div className="flex items-start gap-2">
//                   <AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-500" />
//                   <div>
//                     <p className="text-sm font-semibold text-red-500">
//                       HealthCheck / Claude Error
//                     </p>
//                     <p className="mt-1 text-sm text-fg">{claudeError}</p>
//                   </div>
//                 </div>
//               </div>
//             )}

//             {claudeNotice && (
//               <div className="mt-5 px-4 py-3 rounded-lg border border-(--warn)/25 bg-(--warn)/8 text-(--warn) text-[13px]">{claudeNotice}</div>
//             )}

//             <div className="mt-12 flex justify-center gap-3 flex-wrap">
//               <Badge icon={<CheckCircle size={13} />} label="Secure & fast" />
//               <Badge icon={<ShieldCheck size={13} />} label="Workspace-safe" />
//               <Badge icon={<Zap size={13} />} label="Automated" />
//             </div>
//           </div>
//         </section>
//       )}

//       {/* REPORT */}

//       {report && (
//         <div className="bg-card border border-line rounded-xl overflow-hidden">
//           {/* REPORT HEADER */}

//           <div className="p-6 md:p-7 border-b border-line">
//             <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5">
//               <div>
//                 <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-faint mb-2">HealthCheck report</p>

//                 <h2 className="text-[24px] md:text-[28px] font-semibold text-fg tracking-[-0.02em]">Container audit</h2>

//                 <p className="text-[13px] text-muted mt-2 flex items-center gap-3">
//                   <span className="inline-flex items-center gap-1.5">
//                     <span className="w-1.5 h-1.5 rounded-full bg-accent" />
//                     {report.passedCount} passed
//                   </span>

//                   <span className="text-faint">·</span>

//                   <span className="inline-flex items-center gap-1.5">
//                     <span className="w-1.5 h-1.5 rounded-full bg-(--danger)" />
//                     {report.failedCount} failed
//                   </span>
//                 </p>
//               </div>

//               <div className="flex items-center gap-5">
//                 <div className="text-right">
//                   <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Score</p>

//                   <p className="text-[40px] font-semibold text-fg leading-none tracking-[-0.04em] mt-1">
//                     {report.score}
//                     <span className="text-[18px] text-faint ml-1">%</span>
//                   </p>
//                 </div>

//                 <div
//                   className="w-14 h-14 rounded-xl flex items-center justify-center font-semibold text-[22px] border"
//                   style={{
//                     background: `color-mix(in srgb, ${verdictColor} 14%, transparent)`,
//                     color: verdictColor,
//                     borderColor: `color-mix(in srgb, ${verdictColor} 25%, transparent)`,
//                   }}
//                 >
//                   {grade}
//                 </div>
//               </div>
//             </div>

//             <div className="mt-6 flex flex-wrap items-center gap-2">
//               <button type="button" onClick={handleRunHealthCheck} disabled={loading} className="btn-secondary py-2! disabled:opacity-50">
//                 <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
//                 {loading ? "Refreshing…" : "Refresh"}
//               </button>

//               <button type="button" onClick={handleOpenInClaude} disabled={claudeLoading} className="btn-secondary py-2! disabled:opacity-50">
//                 {claudeLoading ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
//                 {claudeLoading ? "Preparing…" : "Open in Claude"}
//               </button>

//               {IN_PAGE_AUDIT_ENABLED && (
//                 <button type="button" onClick={handleInPageAudit} disabled={auditLoading} className="btn-secondary py-2! disabled:opacity-50">
//                   {auditLoading ? <Loader2 size={13} className="animate-spin" /> : null}
//                   {auditLoading ? "Claude is auditing…" : "Claude AI Audit"}
//                 </button>
//               )}

//               <button type="button" onClick={handleDownloadPDF} className="btn-primary py-2!">
//                 <Download size={13} />
//                 Download PDF
//               </button>
//             </div>

//             {pageError && <p className="mt-3 text-[12.5px] text-(--danger)">{pageError}</p>}
//             {claudeError && <p className="mt-3 text-[12.5px] text-(--danger)">{claudeError}</p>}
//             {claudeNotice && <p className="mt-3 text-[12.5px] text-(--warn)">{claudeNotice}</p>}

//             {/* CLAUDE AUDIT RESULT: appears when the optional in-page Claude AI Audit finishes */}
//             {claudeResult && (
//               <ClaudeResultPanel result={claudeResult} onClear={clearAudit} />
//             )}
//           </div>

//           {/* BODY */}

//           <div className="p-6 md:p-7">
//             <CompactHealthCheckSummary
//               report={report}
//               selection={{
//                 accountId: store.selectedAccountId,
//                 containerId: store.selectedContainerId,
//                 workspaceId: store.selectedWorkspaceId,
//               }}
//               onDeleted={handleRunHealthCheck}
//               onFixWithAI={handleFixWithAI}
//             />

//             <HealthCheckTable
//               results={report.results}
//               passedCount={report.passedCount}
//               failedCount={report.failedCount}
//               selection={{
//                 accountId: store.selectedAccountId,
//                 containerId: store.selectedContainerId,
//                 workspaceId: store.selectedWorkspaceId,
//               }}
//               onDeleted={handleRunHealthCheck}
//               onFixWithAI={handleFixWithAI}
//             />

//             {/* NOTE */}

//             <div className="mt-10 flex items-start gap-3 p-4 rounded-lg border border-line bg-card-hi">
//               <AlertTriangle size={15} className="text-(--warn) mt-0.5 shrink-0" />

//               <p className="text-[13px] text-muted leading-relaxed">
//                 <span className="font-medium text-fg">Note:</span> This report is based on best-practice GTM rules and automated scanning. Always validate in
//                 Preview Mode before publishing.
//               </p>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* FEATURES */}

//       {!report && (
//         <section className="border-t border-line mt-16 pt-16">
//           <div className="text-center mb-10">
//             <h3 className="text-[26px] font-semibold text-fg">Why HealthCheck?</h3>

//             <p className="text-muted mt-2 max-w-xl mx-auto text-[14.5px]">
//               Improve tracking accuracy, reduce container clutter, and optimize tag performance.
//             </p>
//           </div>

//           <div className="grid md:grid-cols-3 gap-4">
//             <FeatureCard
//               icon={<BarChart3 size={18} />}
//               accent="#3b82f6"
//               title="Tag performance audit"
//               body="Identify slow tags, excessive triggers, and unnecessary execution that impact load time."
//             />
//             <FeatureCard
//               icon={<ShieldCheck size={18} />}
//               accent="#10b981"
//               title="Tracking validation"
//               body="Validate tag firing logic, variable configuration, and ensure correct analytics tracking."
//             />
//             <FeatureCard
//               icon={<FileText size={18} />}
//               accent="#f59e0b"
//               title="Smart reports"
//               body="Structured report with issues, severity levels, and actionable recommendations."
//             />
//           </div>
//         </section>
//       )}
//     </div>
//   );
// }

// /* =====================================================
//    HEALTHCHECK RULES
// ===================================================== */

// const itemName = (item: AffectedItem): string =>
//   item?.name || item?.id || "Unnamed";

// function getGtmResourceId(
//   item: AffectedItem,
//   resourceType: GtmResourceType
// ): string | null {
//   if (resourceType === "tags") {
//     const tag = item as GtmAffectedItem;
//     return tag.tagId != null ? String(tag.tagId) : null;
//   }
//   if (resourceType === "triggers") {
//     const trigger = item as GtmAffectedItem;
//     return trigger.triggerId != null ? String(trigger.triggerId) : null;
//   }
//   const variable = item as GtmAffectedItem;
//   return variable.variableId != null ? String(variable.variableId) : null;
// }

// /* =====================================================
//    OPEN AN ITEM IN GOOGLE TAG MANAGER
//    Builds a link to the exact tag / trigger / variable in the selected
//    account, container and workspace.
// ===================================================== */

// const GTM_UI_BASE = "https://tagmanager.google.com/#/container";

// function buildGtmItemUrl(
//   item: GtmAffectedItem,
//   resourceType: GtmResourceType,
//   selection: GtmSelection
// ): string | null {
//   // 1) The link GTM's own API gave us for this exact item.
//   if (typeof item.tagManagerUrl === "string" && item.tagManagerUrl.startsWith("https://tagmanager.google.com/")) {
//     return item.tagManagerUrl;
//   }

//   // 2) Build it from the selected account / container / workspace and the item's ID.
//   const rawId = item.id ?? getGtmResourceId(item, resourceType);
//   const id = rawId != null && String(rawId) !== "" ? String(rawId) : null;
//   const { accountId, containerId, workspaceId } = selection;
//   if (id && accountId && containerId && workspaceId) {
//     const singular = resourceType.slice(0, -1); // tags -> tag, triggers -> trigger, variables -> variable
//     return `${GTM_UI_BASE}/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}/${resourceType}/${id}?apiLink=${singular}`;
//   }

//   // 3) A link prepared by the rule engine, if there is one.
//   return item.editUrl || null;
// }

// /** Every affected item of a rule together with its type, in the same order as allAffected(). */
// function allAffectedAssets(rule: HealthCheckResult): { item: GtmAffectedItem; resourceType: GtmResourceType }[] {
//   const groups: [GtmAffectedItem[] | undefined, GtmResourceType][] = [
//     [rule.affectedTags, "tags"],
//     [rule.affectedTriggers, "triggers"],
//     [rule.affectedVariables, "variables"],
//     [rule.unusedTags, "tags"],
//     [rule.unusedTriggers, "triggers"],
//     [rule.unusedVariables, "variables"],
//   ];
//   return groups.flatMap(([items, resourceType]) => (items ?? []).map((item) => ({ item, resourceType })));
// }

// /** The account / container / workspace currently selected in the dashboard. */
// function useGtmSelection(): GtmSelection {
//   const store = useDashboardStore();
//   return {
//     accountId: store.selectedAccountId,
//     containerId: store.selectedContainerId,
//     workspaceId: store.selectedWorkspaceId,
//   };
// }

// /** A name that opens its tag, trigger or variable in Google Tag Manager (new tab). */
// function GtmItemLink({
//   item,
//   resourceType,
//   selection,
//   className,
//   showIcon = true,
//   children,
// }: {
//   item: GtmAffectedItem;
//   resourceType: GtmResourceType;
//   selection: GtmSelection;
//   className?: string;
//   showIcon?: boolean;
//   children?: ReactNode;
// }) {
//   const href = buildGtmItemUrl(item, resourceType, selection);
//   const label = children ?? itemName(item);

//   if (!href) return <span className={className}>{label}</span>;

//   return (
//     <a
//       href={href}
//       target="_blank"
//       rel="noopener noreferrer"
//       title="Open in Google Tag Manager"
//       onClick={(event) => event.stopPropagation()}
//       className={`${className ?? ""} cursor-pointer transition-opacity hover:opacity-80`}
//     >
//       {label}
//       {showIcon && <ExternalLink size={10} className="ml-1 shrink-0 opacity-60" />}
//     </a>
//   );
// }

// function RuleTitleWithTooltip({
//   title,
//   description,
// }: {
//   title: string;
//   description: string;
// }) {
//   const tooltip = description || title;
//   const [tooltipPosition, setTooltipPosition] = useState<{
//     left: number;
//     top: number;
//   } | null>(null);

//   const showTooltip = (
//     event: ReactMouseEvent<HTMLButtonElement> | ReactFocusEvent<HTMLButtonElement>
//   ) => {
//     const rect = event.currentTarget.getBoundingClientRect();
//     setTooltipPosition({
//       left: Math.max(8, Math.min(rect.left, window.innerWidth - 340)),
//       top: Math.min(rect.bottom + 8, window.innerHeight - 120),
//     });
//   };

//   return (
//     <span className="inline-flex items-center gap-1.5">
//       <span>{title}</span>
//       <button
//         type="button"
//         aria-label={`Rule details: ${tooltip}`}
//         onMouseEnter={showTooltip}
//         onMouseLeave={() => setTooltipPosition(null)}
//         onFocus={showTooltip}
//         onBlur={() => setTooltipPosition(null)}
//         className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line text-[10px] font-medium leading-none text-muted hover:text-fg"
//       >
//         ?
//       </button>
//       {tooltipPosition &&
//         typeof document !== "undefined" &&
//         createPortal(
//           <span
//             role="tooltip"
//             className="pointer-events-none fixed z-100 w-80 max-h-[50vh] overflow-y-auto whitespace-normal wrap-break-word rounded-md border border-line bg-card p-3 text-left text-[13px] leading-5 text-fg shadow-xl"
//             style={{
//               left: tooltipPosition.left,
//               top: tooltipPosition.top,
//             }}
//           >
//             {tooltip}
//           </span>,
//           document.body
//         )}
//     </span>
//   );
// }

// function CompactHealthCheckSummary({
//   report,
//   selection,
//   onDeleted,
//   onFixWithAI,
// }: {
//   report: HealthCheckReport;
//   selection: GtmSelection;
//   onDeleted: () => Promise<void>;
//   onFixWithAI: HealthCheckFixHandler;
// }) {
//   const [expandedRules, setExpandedRules] = useState<Set<string>>(
//     () => new Set()
//   );
//   const [fixRule, setFixRule] = useState<HealthCheckResult | null>(null);
//   const [deleteRule, setDeleteRule] = useState<HealthCheckResult | null>(null);
//   const counts = report.counts ?? { tags: 0, triggers: 0, variables: 0 };
//   const scanned = [
//     { label: "Tags", value: counts.tags },
//     { label: "Triggers", value: counts.triggers },
//     { label: "Variables", value: counts.variables },
//   ];

//   return (
//     <div className="mb-8 overflow-hidden rounded-xl border border-line bg-card-hi">
//       <div className="grid grid-cols-3 border-b border-line">
//         {scanned.map((box, index) => (
//           <div key={box.label} className={`px-4 py-3 ${index > 0 ? "border-l border-line" : ""}`}>
//             <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
//               {box.label} scanned
//             </p>
//             <p className="mt-1 text-[22px] font-semibold leading-tight text-fg">
//               {box.value}
//             </p>
//           </div>
//         ))}
//       </div>

//       <div className="overflow-x-auto">
//         <table className="w-full min-w-175 text-left">
//           <tbody>
//             {report.results.map((rule, index) => {
//               const items = allAffected(rule);
//               const affectedAssets = allAffectedAssets(rule);
//               const assets = getRuleAffectedAssets(rule);
//               const expanded = expandedRules.has(rule.id);

//               return (
//                 <tr key={rule.id} className={index > 0 ? "border-t border-line" : ""}>
//                   <td className="w-[30%] px-4 py-2.5 align-top text-[13px] text-fg">
//                     <RuleTitleWithTooltip
//                       title={rule.title}
//                       description={rule.description}
//                     />
//                   </td>
//                   <td className="w-40 whitespace-nowrap px-4 py-2.5 align-top">
//                     {!rule.passed && items.length > 0 ? (
//                       <span className="inline-flex min-w-5 items-center justify-center rounded-md border border-(--danger)/20 bg-(--danger)/10 px-1.5 py-0.5 font-mono text-[11.5px] text-(--danger)">
//                         {items.length}
//                       </span>
//                     ) : rule.passed ? (
//                       <span className="inline-flex items-center gap-1 text-[12px] text-accent">
//                         <CheckCircle size={13} />
//                         No Issue Found
//                       </span>
//                     ) : (
//                       <span className="inline-flex items-center rounded-md border border-(--danger)/20 bg-(--danger)/10 px-1.5 py-0.5 text-[11.5px] text-(--danger)">
//                         Review
//                       </span>
//                     )}
//                   </td>
//                   <td className="px-4 py-2.5 align-top text-[12px] text-muted">
//                     {items.length > 0 && (
//                       <>
//                         {affectedAssets
//                           .slice(0, expanded ? affectedAssets.length : 6)
//                           .map(({ item, resourceType }, linkIndex) => (
//                             <span key={`${resourceType}-${item.id ?? itemName(item)}-${linkIndex}`}>
//                               {linkIndex > 0 && ", "}
//                               <GtmItemLink
//                                 item={item}
//                                 resourceType={resourceType}
//                                 selection={selection}
//                                 showIcon={false}
//                                 className="underline decoration-dotted underline-offset-2 hover:text-fg"
//                               />
//                             </span>
//                           ))}
//                         {items.length > 6 && (
//                           <>
//                             {", "}
//                             <button
//                               type="button"
//                               onClick={() =>
//                                 setExpandedRules((previous) => {
//                                   const next = new Set(previous);
//                                   if (expanded) next.delete(rule.id);
//                                   else next.add(rule.id);
//                                   return next;
//                                 })
//                               }
//                               className="text-accent hover:underline"
//                               aria-expanded={expanded}
//                             >
//                               {expanded ? "Show less" : `+${items.length - 6} more`}
//                             </button>
//                           </>
//                         )}
//                       </>
//                     )}
//                   </td>
//                   <td className="w-28 px-4 py-2.5 text-right align-top">
//                     {!rule.passed && rule.recommendation && (
//                       <button
//                         type="button"
//                         onClick={() => setFixRule(rule)}
//                         className="btn-secondary inline-flex whitespace-nowrap px-3! py-1.5! text-[11.5px]"
//                       >
//                         Fix this
//                       </button>
//                     )}
//                     {!rule.passed &&
//                       !rule.recommendation &&
//                       !isReadOnlyAccess() &&
//                       assets.some((asset) => asset.id) && (
//                         <button
//                           type="button"
//                           onClick={() => setDeleteRule(rule)}
//                           className="btn-secondary ml-2 inline-flex whitespace-nowrap border-(--danger)/30 px-3! py-1.5! text-[11.5px] text-(--danger)"
//                         >
//                           Delete
//                         </button>
//                       )}
//                   </td>
//                 </tr>
//               );
//             })}
//           </tbody>
//         </table>
//       </div>
//       {fixRule && (
//         <FixThisModal
//           rule={fixRule}
//           onClose={() => setFixRule(null)}
//           onFixWithAI={onFixWithAI}
//           selection={selection}
//           onDeleted={onDeleted}
//         />
//       )}
//       {deleteRule && (
//         <DeleteAffectedItemsModal
//           rule={deleteRule}
//           selection={selection}
//           onClose={() => setDeleteRule(null)}
//           onDeleted={onDeleted}
//         />
//       )}
//     </div>
//   );
// }

// function FixThisModal({
//   rule,
//   onClose,
//   onFixWithAI,
//   selection,
//   onDeleted,
// }: {
//   rule: HealthCheckResult;
//   onClose: () => void;
//   onFixWithAI: HealthCheckFixHandler;
//   selection: GtmSelection;
//   onDeleted: () => Promise<void>;
// }) {
//   const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
//   const [loadingAI, setLoadingAI] = useState(false);
//   const [error, setError] = useState<string | null>(null);
//   const hasAffectedAssets = getRuleAffectedAssets(rule).length > 0;

//   const handleAiFix = async (selectedAssets?: HealthCheckAsset[]) => {
//     setLoadingAI(true);
//     setError(null);
//     try {
//       setAiSuggestion(await onFixWithAI(rule, selectedAssets));
//     } catch (requestError) {
//       setError(
//         requestError instanceof Error
//           ? requestError.message
//           : "Could not generate an AI fix."
//       );
//     } finally {
//       setLoadingAI(false);
//     }
//   };

//   const fixWithAIButton = (selectedAssets?: HealthCheckAsset[]) => (
//     <button
//       type="button"
//       onClick={() => void handleAiFix(selectedAssets)}
//       disabled={
//         loadingAI ||
//         ((rule.id === "HC_HR_005" || rule.id === "HC_MR_014") &&
//           !selectedAssets?.some((asset) => asset.resourceType === "tags"))
//       }
//       className="btn-primary disabled:opacity-50"
//     >
//       {loadingAI
//         ? "Preparing Claude prompt…"
//         : rule.id === "HC_HR_005" || rule.id === "HC_MR_014"
//           ? "Fix selected HTML with AI"
//           : "Open in Claude"}
//     </button>
//   );

//   return (
//     <div
//       className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
//       onMouseDown={(event) => {
//         if (event.target === event.currentTarget) onClose();
//       }}
//     >
//       <section
//         role="dialog"
//         aria-modal="true"
//         aria-labelledby="healthcheck-fix-title"
//         className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-card p-5 shadow-xl"
//       >
//         <div className="flex items-start justify-between gap-4">
//           <div>
//             <h2
//               id="healthcheck-fix-title"
//               className="text-[16px] font-semibold text-fg"
//             >
//               Fix this rule
//             </h2>
//             <p className="mt-1 text-[13px] text-muted">{rule.title}</p>
//           </div>
//           <button
//             type="button"
//             onClick={onClose}
//             className="btn-secondary shrink-0 px-3! py-1.5! text-[11.5px]"
//           >
//             Close
//           </button>
//         </div>

//         <div className="mt-4 rounded-lg border border-line bg-card-hi p-3 text-[13px] leading-relaxed text-fg">
//           <span className="font-semibold">Fix:</span>{" "}
//           {rule.recommendation || "No specific recommendation is available."}
//         </div>

//         {hasAffectedAssets ? (
//           <DeleteAffectedItemsModal
//             rule={rule}
//             selection={selection}
//             onClose={onClose}
//             onDeleted={onDeleted}
//             footerAction={(selectedAssets) =>
//               fixWithAIButton(selectedAssets)
//             }
//             embedded
//           />
//         ) : (
//           <div className="mt-4 flex justify-end">{fixWithAIButton()}</div>
//         )}

//         <p className="mt-2 text-[11.5px] text-muted">
//           {rule.id === "HC_MR_014" ? "Select the large Custom HTML tags you want to optimize. Their complete HTML source will be included in your Claude prompt. GTM will not be changed." : rule.id === "HC_HR_005" ? "Selected Custom HTML source will be included in a prompt for Claude to generate a try/catch-safe version. GTM will not be changed." : "Claude will review the selected finding and suggest a fix. It will not change your GTM container."}
//         </p>

//         {error && (
//           <p role="alert" className="mt-3 text-[12px] text-(--danger)">
//             {error}
//           </p>
//         )}
//         {aiSuggestion && (
//           <div className="mt-4 rounded-lg border border-accent/20 bg-accent-soft p-3">
//             <p className="mb-1 text-[12px] font-semibold text-fg">
//               Claude prompt status
//             </p>
//             <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted">
//               {aiSuggestion}
//             </p>
//           </div>
//         )}
//       </section>
//     </div>
//   );
// }

// function DeleteAffectedItemsModal({
//   rule,
//   selection,
//   onClose,
//   onDeleted,
//   embedded = false,
//   footerAction,
// }: {
//   rule: HealthCheckResult;
//   selection: GtmSelection;
//   onClose: () => void;
//   onDeleted: () => Promise<void>;
//   embedded?: boolean;
//   footerAction?: (selectedAssets: HealthCheckAsset[]) => ReactNode;
// }) {
//   const assets = getRuleAffectedAssets(rule);
//   const [selected, setSelected] = useState<Set<string>>(() => new Set());
//   const [deleting, setDeleting] = useState(false);
//   const [error, setError] = useState<string | null>(null);

//   const selectedAssets = assets.filter((asset) => selected.has(`${asset.resourceType}:${asset.id ?? itemName(asset.item)}`));

//   const handleDelete = async () => {
//     if (selectedAssets.length === 0) return;
//     if (!selection.accountId || !selection.containerId || !selection.workspaceId) {
//       setError("Select an account, container, and workspace before deleting.");
//       return;
//     }

//     setDeleting(true);
//     setError(null);
//     let deletedCount = 0;
//     try {
//       const inventoryByType = new Map<GtmResourceType, Record<string, unknown>[]>();
//       const getInventory = async (resourceType: GtmResourceType) => {
//         const cached = inventoryByType.get(resourceType);
//         if (cached) return cached;

//         const query = new URLSearchParams({
//           accountId: selection.accountId!,
//           containerId: selection.containerId!,
//           workspaceId: selection.workspaceId!,
//         });

//         const response = await fetch(`/api/auth/gtm/${resourceType}?${query}`);
//         const data = (await response.json().catch(() => null)) as | Record<string, unknown> | null;
//         if (!response.ok || !data) {
//           throw new Error(typeof data?.error === "string" ? data.error : `Could not load ${resourceType} from the selected GTM workspace.`);
//         }

//         const listKey = resourceType === "tags" ? "tag" : resourceType === "triggers" ? "trigger" : "variable";
//         const inventory = data[listKey];
//         if (!Array.isArray(inventory)) {
//           throw new Error(`The GTM ${resourceType} list response was invalid.`);
//         }
//         const records = inventory.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null && !Array.isArray(item));
//         inventoryByType.set(resourceType, records);
//         return records;
//       };

//       const resolvedAssets: {
//         item: GtmAffectedItem;
//         resourceType: GtmResourceType;
//         id: string;
//       }[] = [];

//       for (const asset of selectedAssets) {
//         let id = asset.id;
//         if (!id) {
//           const idField = asset.resourceType === "tags" ? "tagId" : asset.resourceType === "triggers" ? "triggerId" : "variableId";
//           const matches = (await getInventory(asset.resourceType)).filter(
//             (record) => record.name === itemName(asset.item)
//           );
//           const ids = matches
//             .map((record) => record[idField])
//             .filter((candidate): candidate is string | number => typeof candidate === "string" || typeof candidate === "number").map(String);
//           if (ids.length !== 1 || !ids[0]) {
//             throw new Error(
//               ids.length > 1
//                 ? `More than one ${asset.resourceType.slice(0, -1)} is named "${itemName(asset.item)}".`
//                 : `Could not find "${itemName(asset.item)}" in the selected GTM workspace.`
//             );
//           }
//           id = ids[0];
//         }

//         resolvedAssets.push({ item: asset.item, resourceType: asset.resourceType, id });
//       }

//       for (const asset of resolvedAssets) {
//         const idParam = asset.resourceType === "tags" ? "tagId" : asset.resourceType === "triggers" ? "triggerId" : "variableId";
//         const query = new URLSearchParams({
//           accountId: selection.accountId,
//           containerId: selection.containerId,
//           workspaceId: selection.workspaceId,
//           [idParam]: asset.id,
//         });
//         const response = await fetch(`/api/auth/gtm/${asset.resourceType}?${query}`, { method: "DELETE" });
//         const data = await response.json().catch(() => null);
//         if (!response.ok || !data?.success) {
//           const details = data?.details?.error?.message || data?.details?.error_description || data?.details?.message || (typeof data?.details === "string" ? data.details : null);
//           throw new Error(
//             details
//               ? `${data?.error || `Could not delete ${itemName(asset.item)}.`} ${details}`
//               : data?.error || `Could not delete ${itemName(asset.item)}.`
//           );
//         }
//         deletedCount += 1;
//       }

//       await onDeleted();
//       onClose();
//     } catch (deleteError) {
//       if (deletedCount > 0) await onDeleted();
//       setError(
//         deleteError instanceof Error
//           ? deleteError.message
//           : "Could not delete the selected GTM assets."
//       );
//     } finally {
//       setDeleting(false);
//     }
//   };

//   const assetSelection = (
//     <>
//       {!embedded && (
//         <p className="mt-3 text-[12px] text-(--danger)">
//           Select the assets to delete. This changes the GTM workspace.
//         </p>
//       )}

//       <div className={`${embedded ? "mt-3" : "mt-4"} grid grid-cols-1 gap-2 sm:grid-cols-2`}>
//         {assets.map((asset) => {
//           const key = `${asset.resourceType}:${asset.id ?? itemName(asset.item)}`;
//           const checked = selected.has(key);

//           return (
//             <label
//               key={key}
//               className="flex items-start gap-2 rounded-md border border-line bg-card-hi p-2.5 text-[12.5px] text-fg"
//             >
//               <input
//                 type="checkbox"
//                 checked={checked}
//                 disabled={deleting}
//                 onChange={() =>
//                   setSelected((previous) => {
//                     const next = new Set(previous);
//                     if (checked) next.delete(key);
//                     else next.add(key);
//                     return next;
//                   })
//                 }
//                 className="mt-0.5"
//               />
//               <span className="min-w-0 flex-1 break-all">
//                 {itemName(asset.item)}
//               </span>
//               <span className="shrink-0 text-[10px] uppercase text-muted">
//                 {asset.resourceType.slice(0, -1)}
//               </span>
//               <GtmItemLink
//                 item={{ ...asset.item, id: asset.id ?? asset.item.id }}
//                 resourceType={asset.resourceType}
//                 selection={selection}
//                 className="inline-flex shrink-0 items-center text-[10px] text-accent hover:underline"
//               >
//                 Open
//               </GtmItemLink>
//             </label>
//           );
//         })}
//       </div>

//       {selectedAssets.some(
//         (asset) => asset.resourceType === "variables"
//       ) && (
//           <p className="mt-3 text-[12px] text-(--warn)" role="status">
//             Deleting a variable may affect attached tags or triggers. Review affected items before continuing.
//           </p>
//         )}
//       {selectedAssets.some(
//         (asset) => asset.resourceType === "triggers"
//       ) && (
//           <p className="mt-3 text-[12px] text-(--warn)" role="status">
//             Deleting a trigger may affect attached tags. Review affected items before continuing.
//           </p>
//         )}

//       {error && (
//         <p role="alert" className="mt-3 text-[12px] text-(--danger)">
//           {error}
//         </p>
//       )}

//       <div className="mt-5 flex justify-end gap-2">
//         {embedded && footerAction?.(selectedAssets)}
//         {!embedded && (
//           <button
//             type="button"
//             onClick={onClose}
//             disabled={deleting}
//             className="btn-secondary"
//           >
//             Cancel
//           </button>
//         )}
//         {!isReadOnlyAccess() && (
//           <button
//             type="button"
//             onClick={handleDelete}
//             disabled={deleting || selectedAssets.length === 0}
//             className="btn-primary bg-(--danger)! disabled:opacity-50"
//           >
//             {deleting ? "Deleting…" : `Delete selected (${selectedAssets.length})`}
//           </button>
//         )}
//       </div>
//     </>
//   );

//   if (embedded) {
//     return (
//       <div className="mt-4 border-t border-line pt-4">
//         <h3 className="text-[13px] font-semibold text-fg">Affected items</h3>
//         {assetSelection}
//       </div>
//     );
//   }

//   return (
//     <div
//       className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
//       onMouseDown={(event) => {
//         if (event.target === event.currentTarget && !deleting) onClose();
//       }}
//     >
//       <section
//         role="dialog"
//         aria-modal="true"
//         aria-labelledby="healthcheck-delete-title"
//         className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-card p-5 shadow-xl"
//       >
//         <h2
//           id="healthcheck-delete-title"
//           className="text-[16px] font-semibold text-fg"
//         >
//           Delete affected GTM assets
//         </h2>
//         <p className="mt-1 text-[13px] text-muted">{rule.title}</p>
//         {assetSelection}
//       </section>
//     </div>
//   );
// }

// type TableFilter = "all" | "failed" | "passed";

// function HealthCheckTable({
//   results,
//   passedCount,
//   failedCount,
//   selection,
//   onDeleted,
//   onFixWithAI,
// }: {
//   results: HealthCheckResult[];
//   passedCount: number;
//   failedCount: number;
//   selection: GtmSelection;
//   onDeleted: () => Promise<void>;
//   onFixWithAI: HealthCheckFixHandler;
// }) {
//   const [filter, setFilter] = useState<TableFilter>("all");
//   const [expandedId, setExpandedId] = useState<string | null>(null);
//   const [fixRule, setFixRule] = useState<HealthCheckResult | null>(null);
//   const [deleteRule, setDeleteRule] = useState<HealthCheckResult | null>(null);

//   const filtered = results.filter((result) => {
//     if (filter === "failed") return !result.passed;
//     if (filter === "passed") return result.passed;
//     return true;
//   });

//   const toggleRow = (result: HealthCheckResult) => {
//     if (!rowHasDetail(result)) return;
//     setExpandedId((previous) => (previous === result.id ? null : result.id));
//   };

//   const tabs: {
//     key: TableFilter;
//     label: string;
//     count: number;
//     tone: "neutral" | "danger" | "accent";
//   }[] = [
//       { key: "all", label: "All", count: results.length, tone: "neutral" },
//       { key: "failed", label: "Failed", count: failedCount, tone: "danger" },
//       { key: "passed", label: "Passed", count: passedCount, tone: "accent" },
//     ];

//   return (
//     <div>
//       <div className="mb-4 flex flex-wrap items-center gap-2">
//         {tabs.map((tab) => {
//           const active = filter === tab.key;
//           const base = "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors";
//           const activeClass = tab.tone === "danger" ? "border-(--danger)/30 bg-(--danger)/10 text-(--danger)" : tab.tone === "accent" ? "border-accent/30 bg-accent-soft text-accent" : "border-edge bg-card-hi text-fg";
//           const idleClass = "border-line bg-card text-muted hover:border-edge hover:text-fg";

//           return (
//             <button
//               key={tab.key}
//               type="button"
//               onClick={() => setFilter(tab.key)}
//               className={`${base} ${active ? activeClass : idleClass}`}
//             >
//               {tab.label}
//               <span className="font-mono text-[11px] opacity-70">
//                 {tab.count}
//               </span>
//             </button>
//           );
//         })}
//       </div>

//       <div className="overflow-hidden rounded-xl border border-line">
//         <div className="overflow-x-auto">
//           <table className="w-full border-collapse text-left">
//             <thead>
//               <tr className="border-b border-line bg-card-hi">
//                 <th className="w-8 px-3 py-2.5" />
//                 <th className="w-23 px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">
//                   ID
//                 </th>
//                 <th className="px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">
//                   Check
//                 </th>
//                 <th className="w-27.5 px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">
//                   Severity
//                 </th>
//                 <th className="w-23 px-3 py-2.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-faint">
//                   Affected
//                 </th>
//                 <th className="w-20 px-3 py-2.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-faint">
//                   Status
//                 </th>
//                 <th className="w-40 px-3 py-2.5 text-right text-[11.5px] font-semibold uppercase tracking-wide text-faint">
//                   Actions
//                 </th>
//               </tr>
//             </thead>

//             <tbody>
//               {filtered.map((result) => (
//                 <FragmentRow
//                   key={result.id}
//                   result={result}
//                   detail={rowHasDetail(result)}
//                   expanded={expandedId === result.id}
//                   affected={affectedItemCount(result)}
//                   onToggle={() => toggleRow(result)}
//                   onFix={() => setFixRule(result)}
//                   onDelete={() => setDeleteRule(result)}
//                 />
//               ))}

//               {filtered.length === 0 && (
//                 <tr>
//                   <td
//                     colSpan={7}
//                     className="px-4 py-8 text-center text-[13px] text-muted"
//                   >
//                     No checks in this view.
//                   </td>
//                 </tr>
//               )}
//             </tbody>
//           </table>
//         </div>
//       </div>

//       <p className="mt-3 text-[12px] text-faint">
//         Tip: click a row to see the fix and affected items.
//       </p>
//       {fixRule && (
//         <FixThisModal
//           rule={fixRule}
//           onClose={() => setFixRule(null)}
//           onFixWithAI={onFixWithAI}
//           selection={selection}
//           onDeleted={onDeleted}
//         />
//       )}
//       {deleteRule && (
//         <DeleteAffectedItemsModal
//           rule={deleteRule}
//           selection={selection}
//           onClose={() => setDeleteRule(null)}
//           onDeleted={onDeleted}
//         />
//       )}
//     </div>
//   );
// }

// function FragmentRow({
//   result,
//   detail,
//   expanded,
//   affected,
//   onToggle,
//   onFix,
//   onDelete,
// }: {
//   result: HealthCheckResult;
//   detail: boolean;
//   expanded: boolean;
//   affected: number;
//   onToggle: () => void;
//   onFix: () => void;
//   onDelete: () => void;
// }) {
//   return (
//     <>
//       <tr
//         onClick={onToggle}
//         className={`border-t border-line transition-colors ${detail ? "cursor-pointer hover:bg-card-hi" : ""} ${expanded ? "bg-card-hi" : ""}`}
//       >
//         <td className="px-3 py-3 align-top">
//           {detail ? (
//             expanded ? (
//               <ChevronDown size={14} className="text-muted" />
//             ) : (
//               <ChevronRight size={14} className="text-faint" />
//             )
//           ) : null}
//         </td>

//         <td className="px-3 py-3 align-top">
//           <span className="font-mono text-[11.5px] text-faint">
//             {result.id}
//           </span>
//         </td>

//         <td className="px-3 py-3 align-top">
//           <RuleTitleWithTooltip
//             title={result.title}
//             description={result.description}
//           />
//           {result.description && (
//             <p className="mt-0.5 line-clamp-1 text-[12px] leading-relaxed text-muted">
//               {result.description}
//             </p>
//           )}
//         </td>

//         <td className="px-3 py-3 align-top">
//           <SeverityBadge severity={result.severity} />
//         </td>

//         <td className="px-3 py-3 text-center align-top">
//           {affected > 0 ? (
//             <span className="inline-flex min-w-5.5 items-center justify-center rounded-md border border-(--danger)/20 bg-(--danger)/10 px-1.5 py-0.5 font-mono text-[11.5px] text-(--danger)">
//               {affected}
//             </span>
//           ) : (
//             <span className="text-[12px] text-faint">—</span>
//           )}
//         </td>
//         <td className="px-3 py-3 text-right align-top">
//           {!result.passed && (
//             <div className="inline-flex items-center gap-2">
//               {result.recommendation && (
//                 <button
//                   type="button"
//                   aria-haspopup="dialog"
//                   onClick={(event) => {
//                     event.stopPropagation();
//                     onFix();
//                   }}
//                   className="btn-secondary inline-flex whitespace-nowrap px-3! py-1.5! text-[11.5px]"
//                 >
//                   Fix this
//                 </button>
//               )}
//               {!result.recommendation &&
//                 !isReadOnlyAccess() &&
//                 getRuleAffectedAssets(result).some((asset) => asset.id) && (
//                   <button
//                     type="button"
//                     aria-haspopup="dialog"
//                     onClick={(event) => {
//                       event.stopPropagation();
//                       onDelete();
//                     }}
//                     className="btn-secondary inline-flex whitespace-nowrap border-(--danger)/30 px-3! py-1.5! text-[11.5px] text-(--danger)"
//                   >
//                     Delete
//                   </button>
//                 )}
//             </div>
//           )}
//         </td>

//         <td className="px-3 py-3 text-center align-top">
//           {result.passed ? (
//             <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent">
//               <CheckCircle size={13} />
//               Pass
//             </span>
//           ) : (
//             <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-(--danger)">
//               <XCircle size={13} />
//               Fail
//             </span>
//           )}
//         </td>
//       </tr>

//       {detail && expanded && (
//         <tr className="border-t border-line bg-card-hi">
//           <td />
//           <td colSpan={6} className="px-3 pb-5 pt-1 align-top">
//             {result.description && (
//               <p className="max-w-2xl text-[13px] leading-relaxed text-muted">
//                 {result.description}
//               </p>
//             )}

//             {result.recommendation && (
//               <div className="mt-3 w-fit max-w-2xl rounded-md border border-(--danger)/20 bg-(--danger)/8 px-3 py-2 text-[12.5px] text-(--danger)">
//                 <span className="font-semibold">Fix:</span>{" "}
//                 {result.recommendation}
//               </div>
//             )}

//             <AffectedList label="Affected Tags" items={result.affectedTags} resourceType="tags" />
//             <AffectedList label="Affected Triggers" items={result.affectedTriggers} resourceType="triggers" />
//             <AffectedList label="Affected Variables" items={result.affectedVariables} resourceType="variables" />
//             <AffectedList label="Unused Tags" items={result.unusedTags} resourceType="tags" />
//             <AffectedList label="Unused Triggers" items={result.unusedTriggers} resourceType="triggers" />
//             <AffectedList label="Unused Variables" items={result.unusedVariables} resourceType="variables" />

//             <AffectedList label={result.passed ? "Checked tags — passed" : "Other tags checked — no issue"} items={result.passedTags} resourceType="tags" total={result.passedCounts?.tags} tone="pass" />
//             <AffectedList label={result.passed ? "Checked triggers — passed" : "Other triggers checked — no issue"} items={result.passedTriggers} resourceType="triggers" total={result.passedCounts?.triggers} tone="pass" />
//             <AffectedList label={result.passed ? "Checked variables — passed" : "Other variables checked — no issue"} items={result.passedVariables} resourceType="variables" total={result.passedCounts?.variables} tone="pass" />
//           </td>
//         </tr>
//       )}
//     </>
//   );
// }

// /* =====================================================
//    SMALL COMPONENTS
// ===================================================== */

// function Badge({ icon, label }: { icon: ReactNode; label: string }) {
//   return (
//     <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-line text-[12.5px] text-muted">
//       <span className="text-accent">{icon}</span>
//       {label}
//     </span>
//   );
// }

// function SeverityBadge({ severity }: { severity: string }) {
//   const tone = severity === "HIGH" ? "var(--danger)" : severity === "MEDIUM" ? "var(--warn)" : "var(--accent)";

//   return (
//     <span
//       className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-[0.12em]"
//       style={{
//         background: `color-mix(in srgb, ${tone} 14%, transparent)`,
//         color: tone,
//         borderColor: `color-mix(in srgb, ${tone} 30%, transparent)`,
//       }}
//     >
//       {severity}
//     </span>
//   );
// }

// function AffectedList({
//   label,
//   items,
//   resourceType = "tags",
//   total,
//   tone = "issue",
// }: {
//   label: string;
//   items?: GtmAffectedItem[];
//   resourceType?: GtmResourceType;
//   total?: number;
//   tone?: "issue" | "pass";
// }) {
//   const [showAll, setShowAll] = useState(false);
//   const selection = useGtmSelection();
//   if (!items || items.length === 0) return null;

//   const LIMIT = 12;
//   const visibleItems = showAll ? items : items.slice(0, LIMIT);
//   const hiddenCount = items.length - visibleItems.length;
//   const chip =
//     tone === "pass"
//       ? "inline-flex items-center rounded-md border border-line bg-card px-2.5 py-1 text-[11.5px] text-fg"
//       : "inline-flex items-center rounded-md border border-(--danger)/20 bg-(--danger)/8 px-2.5 py-1 text-[11.5px] text-fg";

//   return (
//     <div className="mt-4">
//       <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
//         {label}{typeof total === "number" ? ` (${total})` : ""}
//       </h4>

//       <div className="flex flex-wrap gap-2">
//         {visibleItems.map((item, index) => {
//           const content = itemName(item);
//           const key = `${item.id ?? getGtmResourceId(item, resourceType) ?? content}-${index}`;
//           return (
//             <GtmItemLink key={key} item={item} resourceType={resourceType} selection={selection} className={chip}>
//               {content}
//               {item.detail && <span className="ml-1.5 font-mono text-[10.5px] opacity-70">→ {item.detail}</span>}
//             </GtmItemLink>
//           );
//         })}

//         {!showAll && items.length > LIMIT && (
//           <button
//             type="button"
//             onClick={(e) => {
//               e.stopPropagation();
//               setShowAll(true);
//             }}
//             className="rounded-md border border-line px-3 py-1.5 text-xs text-muted hover:text-fg"
//           >
//             Show {items.length - LIMIT} more
//           </button>
//         )}

//         {hiddenCount > 0 && showAll && <span className="px-2 py-1.5 text-xs text-faint">+{hiddenCount} not listed</span>}
//       </div>
//     </div>
//   );
// }

// function FeatureCard({ icon, accent, title, body }: { icon: ReactNode; accent: string; title: string; body: string }) {
//   return (
//     <div className="bg-card p-6 rounded-xl border border-line transition-all hover:border-edge hover:bg-card-hi">
//       <div
//         className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
//         style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}
//       >
//         {icon}
//       </div>

//       <h4 className="text-[15px] font-semibold text-fg mb-1.5">{title}</h4>
//       <p className="text-[13px] text-muted leading-relaxed">{body}</p>
//     </div>
//   );
// }

"use client";

import {
  CheckCircle,
  ShieldCheck,
  Zap,
  BarChart3,
  FileText,
  XCircle,
  AlertTriangle,
  Download,
  RefreshCw,
  ExternalLink,
  Loader2,
  ChevronDown,
  ChevronRight,
  Tag,
  MousePointerClick,
  Braces,
  X,
  Trash2,
  Sparkles,
} from "lucide-react";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { createPortal } from "react-dom";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent as ReactMouseEvent,
  type FocusEvent as ReactFocusEvent,
} from "react";

import type { AffectedItem, HealthCheckResult } from "@/lib/healthcheck/types";
import { useDashboardStore } from "@/app/store/useDashboardStore";


type HealthCheckCounts = { tags: number; triggers: number; variables: number };
type GtmResourceType = "tags" | "triggers" | "variables";
type GtmSelection = {
  accountId?: string | null;
  containerId?: string | null;
  workspaceId?: string | null;
};
type GtmAffectedItem = AffectedItem & {
  path?: string;
  detail?: string;
  editUrl?: string;
  /** Link GTM's API returns for the item. Used first when present. */
  tagManagerUrl?: string;
  tagId?: string | number;
  triggerId?: string | number;
  variableId?: string | number;
};
type HealthCheckAsset = {
  item: GtmAffectedItem;
  resourceType: GtmResourceType;
  id: string | null;
};
type HealthCheckFixHandler = (
  rule: HealthCheckResult,
  selectedAssets?: HealthCheckAsset[]
) => Promise<string>;

type HealthCheckReport = {
  score: number;
  passedCount: number;
  failedCount: number;
  counts?: HealthCheckCounts;
  results: HealthCheckResult[];
};

type HealthCheckApiResponse = {
  success?: boolean;
  healthReport?: unknown;
  report?: unknown;
  results?: HealthCheckResult[];
  score?: number;
  scoreReliable?: boolean;
  scoreLabel?: string;
  passedCount?: number;
  failedCount?: number;
  counts?: {
    tags?: number;
    triggers?: number;
    variables?: number;
  };
  warnings?: string[];
  error?: string;
  details?: string;
};

/* =====================================================
   HELPERS
===================================================== */

function normalizeHealthReport(
  data: HealthCheckApiResponse | null | undefined
): HealthCheckReport | null {
  if (!data) return null;

  const candidate =
    data.healthReport ??
    data.report ??
    data;

  if (!candidate || typeof candidate !== "object") {
    return null;
  }

  const value = candidate as Partial<HealthCheckApiResponse> & Partial<HealthCheckReport>;

  // Accept both nested and top-level results.
  const results = Array.isArray(value.results)
    ? value.results
    : Array.isArray(data.results)
      ? data.results
      : [];

  if (!Array.isArray(results)) return null;

  return {
    score: Number(value.score ?? data.score ?? 0),

    passedCount: Number(
      value.passedCount ??
      data.passedCount ??
      results.filter((r: HealthCheckResult) => r?.passed === true).length
    ),

    failedCount: Number(
      value.failedCount ??
      data.failedCount ??
      results.filter((r: HealthCheckResult) => r?.passed === false).length
    ),

    counts: value.counts ?? data.counts
      ? {
        tags: Number(
          value.counts?.tags ?? data.counts?.tags ?? 0
        ),
        triggers: Number(
          value.counts?.triggers ?? data.counts?.triggers ?? 0
        ),
        variables: Number(
          value.counts?.variables ?? data.counts?.variables ?? 0
        ),
      }
      : undefined,

    results,
  };
}

/** Every affected / unused item attached to one check. */
function allAffected(r?: HealthCheckResult | null): AffectedItem[] {
  if (!r) return [];
  return [
    ...(r.affectedTags ?? []),
    ...(r.affectedTriggers ?? []),
    ...(r.affectedVariables ?? []),
    ...(r.unusedTags ?? []),
    ...(r.unusedTriggers ?? []),
    ...(r.unusedVariables ?? []),
  ];
}

function getRuleAffectedAssets(
  result: HealthCheckResult
): HealthCheckAsset[] {
  const groups: { items: GtmAffectedItem[]; resourceType: GtmResourceType }[] = [
    {
      items: [
        ...(result.affectedTags ?? []),
        ...(result.unusedTags ?? []),
        ...(result.pausedTags ?? []),
      ],
      resourceType: "tags",
    },
    {
      items: [
        ...(result.affectedTriggers ?? []),
        ...(result.unusedTriggers ?? []),
      ],
      resourceType: "triggers",
    },
    {
      items: [
        ...(result.affectedVariables ?? []),
        ...(result.unusedVariables ?? []),
      ],
      resourceType: "variables",
    },
  ];

  const seen = new Set<string>();
  return groups.flatMap(({ items, resourceType }) =>
    items.map((item) => {
      const id = getGtmResourceId(item, resourceType);
      return { item, resourceType, id };
    }).filter(({ item, id }) => {
      const key = `${resourceType}:${id ?? itemName(item)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
  );
}

function affectedItemCount(result: HealthCheckResult): number {
  return allAffected(result).length;
}

function rowHasDetail(result: HealthCheckResult): boolean {
  return Boolean(
    result.recommendation ||
    result.description ||
    affectedItemCount(result) > 0
  );
}

/* =====================================================
   CLAUDE AUDIT RESULT
   The text is written by Claude on the server (/api/healthcheck/audit).
===================================================== */

const AUDIT_CLEAR_AFTER_MS = 10 * 60 * 1000; // result clears after 10 minutes

/** Longest URL-encoded prompt put in the Claude link. Longer prompts are copied to the clipboard instead. */
const CLAUDE_PREFILL_MAX_ENCODED_LENGTH = 7500;

/** Set NEXT_PUBLIC_ENABLE_IN_PAGE_AUDIT=true (and ANTHROPIC_API_KEY on the server) to show the in-page audit button. */
const IN_PAGE_AUDIT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_IN_PAGE_AUDIT === "true";

function ClaudeResultPanel({
  result,
  onClear,
}: {
  result: string;
  onClear: () => void;
}) {
  return (
    <div className="mt-5 rounded-xl border border-line bg-card-hi p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[15px] font-semibold text-fg">Claude audit</h3>
          <p className="mt-1 text-[12px] text-muted">
            Not saved. Clears automatically after 10 minutes.
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="btn-secondary px-3! py-1.5! text-[11.5px]"
        >
          Clear
        </button>
      </div>
      <div className="mt-4 whitespace-pre-wrap text-[13px] leading-relaxed text-fg">
        {result}
      </div>
    </div>
  );
}

async function fetchReport(ids: { accountId: string; containerId: string; workspaceId: string }): Promise<HealthCheckReport> {
  const res = await fetch("/api/auth/healthcheck", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ids),
  });
  const data = (await res.json().catch(() => null)) as HealthCheckApiResponse | null;

  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || `HealthCheck request failed (${res.status}).`);
  }
  const normalized = normalizeHealthReport(data);
  if (!normalized) throw new Error("HealthCheck API returned an invalid report.");
  return normalized;
}

function getSelectedIds() {
  const s = useDashboardStore.getState();
  if (!s.selectedAccountId || !s.selectedContainerId || !s.selectedWorkspaceId) return null;
  return { accountId: s.selectedAccountId, containerId: s.selectedContainerId, workspaceId: s.selectedWorkspaceId };
}

/** UI-only hint set by the login callback. Google enforces the real limit:
 *  a read-only token cannot edit or delete anything in GTM. */
function isReadOnlyAccess(): boolean {
  return (
    typeof document !== "undefined" &&
    document.cookie.split("; ").some((c) => c === "gtm_access=readonly")
  );
}

/* =====================================================
   PAGE
===================================================== */

export default function HealthCheckPage() {
  const store = useDashboardStore();

  const [loading, setLoading] = useState(false);
  const [claudeLoading, setClaudeLoading] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [report, setReport] = useState<HealthCheckReport | null>(null);
  const [claudeNotice, setClaudeNotice] = useState<string | null>(null);
  const [claudeError, setClaudeError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  /* Claude's audit result, shown in the UI and cleared automatically. */
  const [claudeResult, setClaudeResult] = useState<string | null>(null);
  const auditTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (auditTimer.current) clearTimeout(auditTimer.current);
    },
    []
  );

  const clearAudit = () => {
    if (auditTimer.current) clearTimeout(auditTimer.current);
    setClaudeResult(null);
  };

  /* ---------- RUN FUNCTIONAL HEALTH CHECK ---------- */

  const handleRunHealthCheck = async () => {
    setClaudeError(null);
    setClaudeNotice(null);
    setPageError(null);

    const ids = getSelectedIds();
    if (!ids) {
      setPageError("Select an account, container, and workspace first.");
      return;
    }

    try {
      setLoading(true);
      const normalized = await fetchReport(ids);
      setReport(normalized);

      /* A fresh scan means the previous Claude audit and notice are out of date. */
      clearAudit();
      setClaudeNotice(null);
      setClaudeError(null);

    } catch (error) {
      console.error("[HealthCheck] Run failed:", error);

      setClaudeError(
        error instanceof Error
          ? error.message
          : "Something went wrong while running HealthCheck."
      );
    } finally {
      setLoading(false);
    }
  };

  /* ---------- OPEN AUDIT IN CLAUDE.AI (NO API KEY REQUIRED) ---------- */

  /**
   * Opens Claude with the prompt already typed in the message box (claude.ai/new?q=...), so the user
   * only presses Enter. Very long prompts do not fit in a link, so they are copied to the clipboard
   * and the user pastes them. Returns a message that says what the user should do next.
   */
  const copyPromptAndOpenClaude = async (
    prompt: string,
    claudeTab: Window | null,
    label = "prompt"
  ): Promise<string> => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch (error) {
      console.warn("Clipboard permission unavailable:", error);
    }

    const encoded = encodeURIComponent(prompt);
    const canPrefill = encoded.length <= CLAUDE_PREFILL_MAX_ENCODED_LENGTH;
    const url = canPrefill ? `https://claude.ai/new?q=${encoded}` : "https://claude.ai/new";

    if (claudeTab) {
      claudeTab.location.href = url;
      claudeTab.focus();
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }

    const message = canPrefill
      ? copied
        ? `Claude opened with the ${label} already typed in. Press Enter to send it. If the box is empty, press Ctrl+V (the ${label} is also copied).`
        : `Claude opened with the ${label} already typed in. Press Enter to send it.`
      : copied
        ? `The ${label} is too long to fill in automatically, so it is copied. In Claude, click the message box, press Ctrl+V, then Enter.`
        : `Claude opened, but the ${label} is too long to fill in automatically and the browser blocked copying. Copy it manually.`;

    setClaudeNotice(message);
    return message;
  };

  /* ---------- OPEN IN CLAUDE.AI (copies the prompt, opens a new tab; no API key) ---------- */

  const buildClaudeAuditPrompt = (currentReport: HealthCheckReport) => {
    const failed = currentReport.results.filter((rule) => !rule.passed);
    const passed = currentReport.results.filter((rule) => rule.passed);

    return [
      "You are a senior Google Tag Manager (GTM) implementation and analytics auditor.",
      "Analyze the actual rule-based HealthCheck report below. Do not invent tags, triggers, variables, issues, or metrics that are not present in the supplied data.",
      "Prioritize critical/high-severity issues, explain business and measurement impact, and provide specific step-by-step remediation guidance.",
      "For every failed rule, explain why it matters, identify the affected assets, and give a safe fix. Distinguish confirmed findings from recommendations or items that need manual validation.",
      "Do not claim to access or modify the user's Google Tag Manager account. Do not recommend publishing without Preview Mode validation.",
      "Return a structured audit with: Executive Summary, Overall Score, Critical/High Findings, Medium/Low Findings, Rule-by-Rule Analysis, Prioritized Fix Plan, Validation Checklist, and Final Recommendations.",
      "\nHEALTHCHECK SUMMARY",
      JSON.stringify({
        score: currentReport.score,
        passedCount: currentReport.passedCount,
        failedCount: currentReport.failedCount,
        counts: currentReport.counts ?? null,
        totalRules: currentReport.results.length,
      }, null, 2),
      "\nFAILED RULES (PRIMARY AUDIT INPUT)",
      JSON.stringify(failed, null, 2),
      "\nPASSED RULES (CONTEXT; DO NOT REPORT THESE AS ISSUES)",
      JSON.stringify(passed, null, 2),
    ].join("\n\n");
  };

  const handleOpenInClaude = async () => {
    if (claudeLoading || !store.selectedWorkspaceId) return;

    // Open synchronously during the click so popup blockers do not block the tab.
    const claudeTab = window.open("about:blank", "_blank");
    setClaudeLoading(true);
    setClaudeError(null);
    setClaudeNotice(null);

    try {
      const ids = getSelectedIds();
      if (!ids) throw new Error("Select an account, container, and workspace before opening the audit.");
      const currentReport = report ?? await fetchReport(ids);
      if (!report) setReport(currentReport);
      await copyPromptAndOpenClaude(buildClaudeAuditPrompt(currentReport), claudeTab, "audit prompt");
    } catch (error) {
      if (claudeTab) claudeTab.close();
      setClaudeError(error instanceof Error ? error.message : "Could not prepare the Claude audit prompt.");
    } finally {
      setClaudeLoading(false);
    }
  };

  /* ---------- OPTIONAL: CLAUDE AUDIT SHOWN IN THE PAGE (needs ANTHROPIC_API_KEY on the server) ---------- */

  const handleInPageAudit = async () => {
    if (auditLoading || !store.selectedWorkspaceId) return;

    setAuditLoading(true);
    setClaudeError(null);
    setClaudeNotice(null);
    clearAudit();

    try {
      const ids = getSelectedIds();
      if (!ids) throw new Error("Select an account, container, and workspace before running the audit.");
      const currentReport = report ?? await fetchReport(ids);
      if (!report) setReport(currentReport);

      const res = await fetch("/api/healthcheck/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ healthReport: currentReport }),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; reply?: string; error?: string }
        | null;
      if (!res.ok || !data?.success || !data.reply) {
        throw new Error(
          data?.error ||
          `Claude could not complete the audit (the server answered ${res.status}${res.statusText ? " " + res.statusText : ""}). Check that /api/healthcheck/audit exists and is deployed.`
        );
      }

      setClaudeResult(data.reply);
      if (auditTimer.current) clearTimeout(auditTimer.current);
      auditTimer.current = setTimeout(() => setClaudeResult(null), AUDIT_CLEAR_AFTER_MS);
    } catch (error) {
      setClaudeError(error instanceof Error ? error.message : "Could not run the Claude audit.");
    } finally {
      setAuditLoading(false);
    }
  };

  const handleFixWithAI = async (
    rule: HealthCheckResult,
    selectedAssets?: HealthCheckAsset[]
  ): Promise<string> => {
    // Open the tab before any async GTM fetch to avoid popup blockers.
    const claudeTab = window.open("about:blank", "_blank");
    if (!report) {
      if (claudeTab) claudeTab.close();
      throw new Error("Run the health check before requesting an AI fix.");
    }

    const isCustomHtmlTryCatchRule = rule.id === "HC_HR_005";
    const isLargeCustomHtmlRule = rule.id === "HC_MR_014";
    const isCustomHtmlSourceRule =
      isCustomHtmlTryCatchRule || isLargeCustomHtmlRule;
    let prompt: string;

    if (isCustomHtmlSourceRule) {
      const selectedTags = (selectedAssets ?? []).filter(
        (asset) => asset.resourceType === "tags"
      );
      if (selectedTags.length === 0) {
        if (claudeTab) claudeTab.close();
        throw new Error("Select at least one affected Custom HTML tag first.");
      }

      const { selectedAccountId, selectedContainerId, selectedWorkspaceId } =
        useDashboardStore.getState();
      if (!selectedAccountId || !selectedContainerId || !selectedWorkspaceId) {
        if (claudeTab) claudeTab.close();
        throw new Error("Select an account, container, and workspace first.");
      }

      const query = new URLSearchParams({
        accountId: selectedAccountId,
        containerId: selectedContainerId,
        workspaceId: selectedWorkspaceId,
      });

      const tagsResponse = await fetch(`/api/auth/gtm/tags?${query}`);
      const tagsData = (await tagsResponse.json().catch(() => null)) as | { tag?: unknown; error?: string } | null;
      if (!tagsResponse.ok || !Array.isArray(tagsData?.tag)) {
        if (claudeTab) claudeTab.close();
        throw new Error(tagsData?.error || "Could not load Custom HTML from this GTM workspace.");
      }

      const workspaceTags = tagsData.tag.filter(
        (tag): tag is GtmAffectedItem & {
          type?: unknown;
          parameter?: unknown;
        } =>
          typeof tag === "object" &&
          tag !== null &&
          !Array.isArray(tag) &&
          "name" in tag &&
          typeof tag.name === "string"
      );
      const htmlSources = selectedTags.map((asset) => {
        const matchedTag = workspaceTags.find((tag) => {
          if (tag.type !== "html") return false;
          const tagId = getGtmResourceId(tag, "tags");
          return asset.id
            ? tagId === asset.id
            : tag.name === itemName(asset.item);
        });
        if (!matchedTag) {
          if (claudeTab) claudeTab.close();
          throw new Error(
            `Could not find the selected Custom HTML tag "${itemName(asset.item)}" in the current workspace.`
          );
        }

        const parameters = Array.isArray(matchedTag.parameter) ? matchedTag.parameter : [];
        const htmlParameter = parameters.find(
          (parameter) =>
            typeof parameter === "object" && parameter !== null && "key" in parameter && parameter.key === "html"
        );
        const html =
          typeof htmlParameter === "object" &&
            htmlParameter !== null &&
            "value" in htmlParameter &&
            typeof htmlParameter.value === "string"
            ? htmlParameter.value
            : "";
        if (!html.trim()) {
          if (claudeTab) claudeTab.close();
          throw new Error(
            `The selected tag "${itemName(asset.item)}" has no Custom HTML code.`
          );
        }
        return { name: itemName(asset.item), html };
      });

      prompt = isCustomHtmlTryCatchRule
        ? [
          "Fix the selected Google Tag Manager Custom HTML code by adding safe, appropriate try/catch handling.",
          "Return the complete corrected HTML for each selected tag, not a diff or general instructions.",
          "Preserve the tag's existing behavior, markup, selectors, URLs, event names, and GTM variables. Do not invent missing business logic.",
          "Wrap executable JavaScript in appropriate try/catch handling without silently swallowing errors; log caught errors with console.error.",
          "Label each output with its exact tag name and provide one fenced html code block per tag. Do not make or claim to make changes to GTM.",
          ...htmlSources.map(
            ({ name, html }, index) =>
              `Selected tag ${index + 1}: ${name}\nComplete original HTML:\n${html}`
          ),
        ].join("\n\n")
        : [
          "You are an expert Google Tag Manager and JavaScript performance engineer.",
          "Optimize the selected large Google Tag Manager Custom HTML code.",
          "Review the complete source and identify oversized or duplicated logic, unnecessary operations, performance bottlenecks, and maintainability problems.",
          "Refactor carefully while preserving the tag's existing behavior and tracking functionality.",
          "Preserve all dataLayer events, GTM variables, selectors, event listeners, tracking IDs, URLs, event names, consent behavior, and business logic.",
          "Do not remove tracking functionality, change measurement destinations, invent missing business logic, or replace GTM variables with guessed values.",
          "Use efficient, readable JavaScript and appropriate error handling. Avoid adding libraries or external dependencies unless absolutely necessary.",
          "Return the COMPLETE optimized HTML for every selected tag, not a diff, summary, or partial snippet. Put each result in its own fenced html code block and label it with the exact GTM tag name.",
          "After the code, briefly list the optimizations and any behavior that needs manual validation. Do not make or claim to make changes to GTM.",
          ...htmlSources.map(
            ({ name, html }, index) =>
              `Selected tag ${index + 1}: ${name}\nComplete original HTML (preserve all required behavior):\n${html}`
          ),
        ].join("\n\n");
    } else {
      prompt = [
        "Suggest a safe, specific way to fix this GTM health-check rule.",
        "Do not make or claim to make changes to the GTM container.",
        `Rule: ${rule.title}`,
        `Description: ${rule.description}`,
        `Rule recommendation: ${rule.recommendation || "None provided."}`,
        `Affected items: ${allAffected(rule).map(itemName).join(", ") || "None listed."}`,
      ].join("\n");
    }

    const completePrompt = [
      "You are a senior Google Tag Manager implementation specialist. Review the following HealthCheck finding and provide a safe, practical remediation.",
      "Do not claim to make changes to the GTM container. Explain any risks and how to validate the change in GTM Preview before publishing.",
      `HealthCheck score: ${report.score}% (${report.passedCount} passed, ${report.failedCount} failed)`,
      `Rule ID: ${rule.id}`,
      `Rule title: ${rule.title}`,
      `Severity: ${rule.severity}`,
      `Description: ${rule.description || "Not provided."}`,
      `Recommendation: ${rule.recommendation || "Not provided."}`,
      `Affected items: ${allAffected(rule).map(itemName).join(", ") || "None listed."}`,
      prompt,
    ].join("\n\n");

    let status: string;
    try {
      status = await copyPromptAndOpenClaude(completePrompt, claudeTab, "fix request");
    } catch (error) {
      if (claudeTab) claudeTab.close();
      throw error;
    }
    return `${status} No GTM changes have been made.`;
  };

  /* ---------- FAILED / PASSED ---------- */

  const failedChecks = report?.results?.filter((r) => !r.passed) ?? [];
  const passedChecks = report?.results?.filter((r) => r.passed) ?? [];

  /* ---------- PDF ---------- */

  const handleDownloadPDF = () => {
    if (!report) return;

    const names = (list?: AffectedItem[]) =>
      list?.map((item) => item.name).filter(Boolean).join(", ") || "-";

    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text(
      "GTM HealthCheck Report",
      14,
      18
    );

    doc.setFontSize(12);
    doc.text(`Score: ${report.score}%`, 14, 30);
    doc.text(`Passed Checks: ${report.passedCount}`, 14, 38);
    doc.text(`Failed Checks: ${report.failedCount}`, 14, 46);

    let currentY = 60;

    if (failedChecks.length > 0) {
      doc.setFontSize(14);
      doc.text("Failed Checks", 14, currentY);
      currentY += 6;

      autoTable(doc, {
        startY: currentY,
        head: [["ID", "Title", "Severity", "Affected Items"]],
        body: failedChecks.map((r) => [
          r.id,
          r.title,
          r.severity,
          `Tags: ${names(r.affectedTags)}\nTriggers: ${names(r.affectedTriggers)}\nVars: ${names(r.affectedVariables)}`,
        ]),
        styles: { fontSize: 9, cellPadding: 2 },
        headStyles: { fontSize: 10 },
      });

      currentY =
        ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY || currentY) + 12;
    }

    if (passedChecks.length > 0) {
      doc.setFontSize(14);
      doc.text("Passed Checks", 14, currentY);
      currentY += 6;

      autoTable(doc, {
        startY: currentY,
        head: [["ID", "Title"]],
        body: passedChecks.map((r) => [r.id, r.title]),
        styles: { fontSize: 10, cellPadding: 2 },
        headStyles: { fontSize: 11 },
      });
    }

    doc.save(
      "GTM_HealthCheck_Report.pdf"
    );
  };

  /* ---------- GRADE ---------- */

  const grade = report ? (report.score >= 80 ? "A" : report.score >= 50 ? "B" : "C") : "";

  const verdictColor =
    report && report.score >= 80 ? "var(--success)" : report && report.score >= 50 ? "var(--warn)" : "var(--danger)";

  /* ---------- RENDER ---------- */

  return (
    <div>
      {/* HERO */}

      {!report && (
        <section className="relative max-w-4xl mx-auto py-16 text-center overflow-hidden">
          <div className="absolute inset-0 grid-bg opacity-30" />
          <div className="hero-glow" />

          <div className="relative">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-accent mb-4">GTM HealthCheck</p>

            <h2 className="text-[clamp(34px,5vw,52px)] font-semibold leading-[1.05] tracking-[-0.025em] text-fg">
              Audit your tag manager,
              <br />
              <span className="text-accent accent-glow-text">in seconds</span>.
            </h2>

            <p className="mt-5 text-[15.5px] text-muted max-w-xl mx-auto leading-relaxed">
              Find tracking issues, unused tags, duplicate triggers, broken variables, and performance bottlenecks with a complete container audit.
            </p>

            <div className="mt-9 flex justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={handleRunHealthCheck}
                disabled={loading || !store.selectedWorkspaceId}
                className="btn-primary px-5! py-2.5! disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Running…
                  </>
                ) : (
                  <>
                    <Zap size={14} />
                    Run HealthCheck
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenInClaude}
                disabled={claudeLoading || !store.selectedWorkspaceId}
                className="btn-secondary px-5! py-2.5! disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {claudeLoading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Preparing…
                  </>
                ) : (
                  <>
                    <ExternalLink size={14} />
                    Open in Claude
                  </>
                )}
              </button>

              {IN_PAGE_AUDIT_ENABLED && (
                <button
                  type="button"
                  onClick={handleInPageAudit}
                  disabled={auditLoading || !store.selectedWorkspaceId}
                  className="btn-secondary px-5! py-2.5! disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {auditLoading ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Claude is auditing…
                    </>
                  ) : (
                    "Claude AI Audit"
                  )}
                </button>
              )}
            </div>

            {!store.selectedWorkspaceId && (
              <p className="mt-4 text-[12.5px] text-(--warn)">Select a workspace before running the audit.</p>
            )}

            {pageError && (
              <div className="mt-5 px-4 py-3 rounded-lg border border-(--danger)/25 bg-(--danger)/8 text-(--danger) text-[13px]">
                {pageError}
              </div>
            )}

            {claudeError && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-500" />
                  <div>
                    <p className="text-sm font-semibold text-red-500">
                      HealthCheck / Claude Error
                    </p>
                    <p className="mt-1 text-sm text-fg">{claudeError}</p>
                  </div>
                </div>
              </div>
            )}

            {claudeNotice && (
              <div className="mt-5 px-4 py-3 rounded-lg border border-(--warn)/25 bg-(--warn)/8 text-(--warn) text-[13px]">{claudeNotice}</div>
            )}

            <div className="mt-12 flex justify-center gap-3 flex-wrap">
              <Badge icon={<CheckCircle size={13} />} label="Secure & fast" />
              <Badge icon={<ShieldCheck size={13} />} label="Workspace-safe" />
              <Badge icon={<Zap size={13} />} label="Automated" />
            </div>
          </div>
        </section>
      )}

      {/* REPORT */}

      {report && (
        <div className="bg-card border border-line rounded-xl overflow-hidden">
          {/* REPORT HEADER */}

          <div className="border-b border-line">
            <div className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${verdictColor}, transparent)` }} />

            <div className="p-6 md:p-7">
              <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-faint">HealthCheck report</p>

                  <h2 className="text-[24px] font-semibold tracking-[-0.02em] text-fg md:text-[28px]">Container audit</h2>

                  <p className="mt-1.5 text-[13.5px] text-muted">
                    {report.score >= 80
                      ? "Your container is in good shape."
                      : report.score >= 50
                        ? "A few things need attention."
                        : "Several issues need attention."}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <StatChip label="Passed" value={report.passedCount} color="var(--accent)" />
                    <StatChip label="Failed" value={report.failedCount} color="var(--danger)" />
                    <StatChip
                      label="High severity"
                      value={failedChecks.filter((rule) => rule.severity === "HIGH").length}
                      color="var(--warn)"
                    />
                  </div>
                </div>

                <ScoreRing score={report.score} grade={grade} color={verdictColor} />
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
                <button type="button" onClick={handleRunHealthCheck} disabled={loading} className="btn-secondary py-2! disabled:opacity-50">
                  <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                  {loading ? "Refreshing…" : "Refresh"}
                </button>

                <button type="button" onClick={handleOpenInClaude} disabled={claudeLoading} className="btn-secondary py-2! disabled:opacity-50">
                  {claudeLoading ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
                  {claudeLoading ? "Preparing…" : "Open in Claude"}
                </button>

                {IN_PAGE_AUDIT_ENABLED && (
                  <button type="button" onClick={handleInPageAudit} disabled={auditLoading} className="btn-secondary py-2! disabled:opacity-50">
                    {auditLoading ? <Loader2 size={13} className="animate-spin" /> : null}
                    {auditLoading ? "Claude is auditing…" : "Claude AI Audit"}
                  </button>
                )}

                <button type="button" onClick={handleDownloadPDF} className="btn-primary ml-auto py-2!">
                  <Download size={13} />
                  Download PDF
                </button>
              </div>

              {pageError && <p className="mt-3 text-[12.5px] text-(--danger)">{pageError}</p>}
              {claudeError && <p className="mt-3 text-[12.5px] text-(--danger)">{claudeError}</p>}
              {claudeNotice && (
                <p className="mt-3 rounded-lg border border-(--warn)/25 bg-(--warn)/8 px-3 py-2 text-[12.5px] text-(--warn)">
                  {claudeNotice}
                </p>
              )}

              {/* CLAUDE AUDIT RESULT: appears when the optional in-page Claude AI Audit finishes */}
              {claudeResult && (
                <ClaudeResultPanel result={claudeResult} onClear={clearAudit} />
              )}
            </div>
          </div>

          {/* BODY */}

          <div className="p-6 md:p-7">
            <CompactHealthCheckSummary
              report={report}
              selection={{
                accountId: store.selectedAccountId,
                containerId: store.selectedContainerId,
                workspaceId: store.selectedWorkspaceId,
              }}
              onDeleted={handleRunHealthCheck}
              onFixWithAI={handleFixWithAI}
            />

            <HealthCheckTable
              results={report.results}
              passedCount={report.passedCount}
              failedCount={report.failedCount}
              selection={{
                accountId: store.selectedAccountId,
                containerId: store.selectedContainerId,
                workspaceId: store.selectedWorkspaceId,
              }}
              onDeleted={handleRunHealthCheck}
              onFixWithAI={handleFixWithAI}
            />

            {/* NOTE */}

            <div className="mt-10 flex items-start gap-3 p-4 rounded-lg border border-line bg-card-hi">
              <AlertTriangle size={15} className="text-(--warn) mt-0.5 shrink-0" />

              <p className="text-[13px] text-muted leading-relaxed">
                <span className="font-medium text-fg">Note:</span> This report is based on best-practice GTM rules and automated scanning. Always validate in
                Preview Mode before publishing.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* FEATURES */}

      {!report && (
        <section className="border-t border-line mt-16 pt-16">
          <div className="text-center mb-10">
            <h3 className="text-[26px] font-semibold text-fg">Why HealthCheck?</h3>

            <p className="text-muted mt-2 max-w-xl mx-auto text-[14.5px]">
              Improve tracking accuracy, reduce container clutter, and optimize tag performance.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <FeatureCard
              icon={<BarChart3 size={18} />}
              accent="#3b82f6"
              title="Tag performance audit"
              body="Identify slow tags, excessive triggers, and unnecessary execution that impact load time."
            />
            <FeatureCard
              icon={<ShieldCheck size={18} />}
              accent="#10b981"
              title="Tracking validation"
              body="Validate tag firing logic, variable configuration, and ensure correct analytics tracking."
            />
            <FeatureCard
              icon={<FileText size={18} />}
              accent="#f59e0b"
              title="Smart reports"
              body="Structured report with issues, severity levels, and actionable recommendations."
            />
          </div>
        </section>
      )}
    </div>
  );
}

/* =====================================================
   HEALTHCHECK RULES
===================================================== */

const itemName = (item: AffectedItem): string =>
  item?.name || item?.id || "Unnamed";

function getGtmResourceId(
  item: AffectedItem,
  resourceType: GtmResourceType
): string | null {
  if (resourceType === "tags") {
    const tag = item as GtmAffectedItem;
    return tag.tagId != null ? String(tag.tagId) : null;
  }
  if (resourceType === "triggers") {
    const trigger = item as GtmAffectedItem;
    return trigger.triggerId != null ? String(trigger.triggerId) : null;
  }
  const variable = item as GtmAffectedItem;
  return variable.variableId != null ? String(variable.variableId) : null;
}

/* =====================================================
   OPEN AN ITEM IN GOOGLE TAG MANAGER
   Builds a link to the exact tag / trigger / variable in the selected
   account, container and workspace.
===================================================== */

const GTM_UI_BASE = "https://tagmanager.google.com/#/container";

function buildGtmItemUrl(
  item: GtmAffectedItem,
  resourceType: GtmResourceType,
  selection: GtmSelection
): string | null {
  // 1) The link GTM's own API gave us for this exact item.
  if (typeof item.tagManagerUrl === "string" && item.tagManagerUrl.startsWith("https://tagmanager.google.com/")) {
    return item.tagManagerUrl;
  }

  // 2) Build it from the selected account / container / workspace and the item's ID.
  const rawId = item.id ?? getGtmResourceId(item, resourceType);
  const id = rawId != null && String(rawId) !== "" ? String(rawId) : null;
  const { accountId, containerId, workspaceId } = selection;
  if (id && accountId && containerId && workspaceId) {
    const singular = resourceType.slice(0, -1); // tags -> tag, triggers -> trigger, variables -> variable
    return `${GTM_UI_BASE}/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}/${resourceType}/${id}?apiLink=${singular}`;
  }

  // 3) A link prepared by the rule engine, if there is one.
  return item.editUrl || null;
}

/** Every affected item of a rule together with its type, in the same order as allAffected(). */
function allAffectedAssets(rule: HealthCheckResult): { item: GtmAffectedItem; resourceType: GtmResourceType }[] {
  const groups: [GtmAffectedItem[] | undefined, GtmResourceType][] = [
    [rule.affectedTags, "tags"],
    [rule.affectedTriggers, "triggers"],
    [rule.affectedVariables, "variables"],
    [rule.unusedTags, "tags"],
    [rule.unusedTriggers, "triggers"],
    [rule.unusedVariables, "variables"],
  ];
  return groups.flatMap(([items, resourceType]) => (items ?? []).map((item) => ({ item, resourceType })));
}

/** The account / container / workspace currently selected in the dashboard. */
function useGtmSelection(): GtmSelection {
  const store = useDashboardStore();
  return {
    accountId: store.selectedAccountId,
    containerId: store.selectedContainerId,
    workspaceId: store.selectedWorkspaceId,
  };
}

/** A name that opens its tag, trigger or variable in Google Tag Manager (new tab). */
function GtmItemLink({
  item,
  resourceType,
  selection,
  className,
  showIcon = true,
  children,
}: {
  item: GtmAffectedItem;
  resourceType: GtmResourceType;
  selection: GtmSelection;
  className?: string;
  showIcon?: boolean;
  children?: ReactNode;
}) {
  const href = buildGtmItemUrl(item, resourceType, selection);
  const label = children ?? itemName(item);

  if (!href) return <span className={className}>{label}</span>;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Open in Google Tag Manager"
      onClick={(event) => event.stopPropagation()}
      className={`${className ?? ""} cursor-pointer transition-opacity hover:opacity-80`}
    >
      {label}
      {showIcon && <ExternalLink size={10} className="ml-1 shrink-0 opacity-60" />}
    </a>
  );
}

function RuleTitleWithTooltip({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const tooltip = description || title;
  const [tooltipPosition, setTooltipPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);

  const showTooltip = (
    event: ReactMouseEvent<HTMLButtonElement> | ReactFocusEvent<HTMLButtonElement>
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltipPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 340)),
      top: Math.min(rect.bottom + 8, window.innerHeight - 120),
    });
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{title}</span>
      <button
        type="button"
        aria-label={`Rule details: ${tooltip}`}
        onMouseEnter={showTooltip}
        onMouseLeave={() => setTooltipPosition(null)}
        onFocus={showTooltip}
        onBlur={() => setTooltipPosition(null)}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line text-[10px] font-medium leading-none text-muted hover:text-fg"
      >
        ?
      </button>
      {tooltipPosition &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            role="tooltip"
            className="pointer-events-none fixed z-100 w-80 max-h-[50vh] overflow-y-auto whitespace-normal wrap-break-word rounded-md border border-line bg-card p-3 text-left text-[13px] leading-5 text-fg shadow-xl"
            style={{
              left: tooltipPosition.left,
              top: tooltipPosition.top,
            }}
          >
            {tooltip}
          </span>,
          document.body
        )}
    </span>
  );
}

/* =====================================================
   SUMMARY (stat cards + "Needs attention" list)
===================================================== */

const SEVERITY_ORDER: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

function severityTone(severity: string): string {
  return severity === "HIGH" ? "var(--danger)" : severity === "MEDIUM" ? "var(--warn)" : "var(--accent)";
}

function CompactHealthCheckSummary({
  report,
  selection,
  onDeleted,
  onFixWithAI,
}: {
  report: HealthCheckReport;
  selection: GtmSelection;
  onDeleted: () => Promise<void>;
  onFixWithAI: HealthCheckFixHandler;
}) {
  const [fixRule, setFixRule] = useState<HealthCheckResult | null>(null);
  const [deleteRule, setDeleteRule] = useState<HealthCheckResult | null>(null);
  const [showPassed, setShowPassed] = useState(false);
  const [expandedRules, setExpandedRules] = useState<Set<string>>(() => new Set());

  const counts = report.counts ?? { tags: 0, triggers: 0, variables: 0 };
  const stats = [
    { label: "Tags scanned", value: counts.tags, icon: <Tag size={16} /> },
    { label: "Triggers scanned", value: counts.triggers, icon: <MousePointerClick size={16} /> },
    { label: "Variables scanned", value: counts.variables, icon: <Braces size={16} /> },
  ];

  const failed = report.results
    .filter((rule) => !rule.passed)
    .sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3));
  const passed = report.results.filter((rule) => rule.passed);
  const readOnly = isReadOnlyAccess();

  return (
    <div className="mb-8 space-y-5">
      {/* SCANNED */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="flex items-center gap-3 rounded-xl border border-line bg-card-hi px-4 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              {stat.icon}
            </span>
            <div>
              <p className="text-[22px] font-semibold leading-none text-fg">{stat.value}</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* NEEDS ATTENTION */}
      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h3 className="text-[14px] font-semibold text-fg">Needs attention</h3>
          <span className="rounded-full border border-(--danger)/20 bg-(--danger)/10 px-2.5 py-0.5 font-mono text-[11.5px] text-(--danger)">
            {failed.length}
          </span>
        </div>

        {failed.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
              <CheckCircle size={20} />
            </span>
            <p className="text-[14px] font-medium text-fg">No issues found</p>
            <p className="text-[12.5px] text-muted">Every check passed for this container.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {failed.map((rule) => {
              const assets = allAffectedAssets(rule);
              const deletable = getRuleAffectedAssets(rule);
              const expanded = expandedRules.has(rule.id);
              const shown = expanded ? assets : assets.slice(0, 4);

              return (
                <li
                  key={rule.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-card-hi/60 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex min-w-0 gap-3">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full" style={{ background: severityTone(rule.severity) }} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-medium text-fg">
                          <RuleTitleWithTooltip title={rule.title} description={rule.description} />
                        </span>
                        <SeverityBadge severity={rule.severity} />
                        {assets.length > 0 && (
                          <span className="rounded-md border border-(--danger)/20 bg-(--danger)/10 px-1.5 py-0.5 font-mono text-[11px] text-(--danger)">
                            {assets.length} affected
                          </span>
                        )}
                      </div>

                      {assets.length > 0 && (
                        <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                          {shown.map(({ item, resourceType }, index) => (
                            <span key={`${resourceType}-${item.id ?? itemName(item)}-${index}`}>
                              {index > 0 && ", "}
                              <GtmItemLink
                                item={item}
                                resourceType={resourceType}
                                selection={selection}
                                showIcon={false}
                                className="underline decoration-dotted underline-offset-2 hover:text-fg"
                              />
                            </span>
                          ))}
                          {assets.length > 4 && (
                            <>
                              {", "}
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() =>
                                  setExpandedRules((previous) => {
                                    const next = new Set(previous);
                                    if (expanded) next.delete(rule.id);
                                    else next.add(rule.id);
                                    return next;
                                  })
                                }
                                className="text-accent hover:underline"
                              >
                                {expanded ? "Show less" : `+${assets.length - 4} more`}
                              </button>
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pl-5 sm:pl-0">
                    {rule.recommendation && (
                      <button
                        type="button"
                        onClick={() => setFixRule(rule)}
                        className="btn-secondary inline-flex whitespace-nowrap px-3! py-1.5! text-[11.5px]"
                      >
                        Fix this
                      </button>
                    )}
                    {!rule.recommendation && !readOnly && deletable.some((asset) => asset.id) && (
                      <button
                        type="button"
                        onClick={() => setDeleteRule(rule)}
                        className="btn-secondary inline-flex whitespace-nowrap border-(--danger)/30 px-3! py-1.5! text-[11.5px] text-(--danger)"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* PASSED (collapsed) */}
      {passed.length > 0 && (
        <div className="rounded-xl border border-line bg-card">
          <button
            type="button"
            onClick={() => setShowPassed((value) => !value)}
            aria-expanded={showPassed}
            className="flex w-full items-center justify-between px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-2 text-[13px] text-muted">
              <CheckCircle size={14} className="text-accent" />
              {passed.length} checks passed
            </span>
            {showPassed ? <ChevronDown size={14} className="text-muted" /> : <ChevronRight size={14} className="text-faint" />}
          </button>

          {showPassed && (
            <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 border-t border-line px-4 py-3 sm:grid-cols-2">
              {passed.map((rule) => (
                <li key={rule.id} className="flex items-center gap-2 text-[12.5px] text-muted">
                  <CheckCircle size={12} className="shrink-0 text-accent" />
                  {rule.title}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {fixRule && (
        <FixThisModal
          rule={fixRule}
          onClose={() => setFixRule(null)}
          onFixWithAI={onFixWithAI}
          selection={selection}
          onDeleted={onDeleted}
        />
      )}
      {deleteRule && (
        <DeleteAffectedItemsModal
          rule={deleteRule}
          selection={selection}
          onClose={() => setDeleteRule(null)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}

function FixThisModal({
  rule,
  onClose,
  onFixWithAI,
  selection,
  onDeleted,
}: {
  rule: HealthCheckResult;
  onClose: () => void;
  onFixWithAI: HealthCheckFixHandler;
  selection: GtmSelection;
  onDeleted: () => Promise<void>;
}) {
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [loadingAI, setLoadingAI] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasAffectedAssets = getRuleAffectedAssets(rule).length > 0;

  const handleAiFix = async (selectedAssets?: HealthCheckAsset[]) => {
    setLoadingAI(true);
    setError(null);
    try {
      setAiSuggestion(await onFixWithAI(rule, selectedAssets));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not generate an AI fix."
      );
    } finally {
      setLoadingAI(false);
    }
  };

  const fixWithAIButton = (selectedAssets?: HealthCheckAsset[]) => (
    <button
      type="button"
      onClick={() => void handleAiFix(selectedAssets)}
      disabled={
        loadingAI ||
        ((rule.id === "HC_HR_005" || rule.id === "HC_MR_014") &&
          !selectedAssets?.some((asset) => asset.resourceType === "tags"))
      }
      className="btn-primary inline-flex items-center gap-2 disabled:opacity-50"
    >
      {loadingAI ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
      {loadingAI
        ? "Preparing Claude prompt…"
        : rule.id === "HC_HR_005" || rule.id === "HC_MR_014"
          ? "Fix selected HTML with AI"
          : "Open in Claude"}
    </button>
  );

  const tone = severityTone(rule.severity);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="healthcheck-fix-title"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-2xl"
      >
        {/* HEADER */}
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div className="flex min-w-0 gap-3.5">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ background: `color-mix(in srgb, ${tone} 12%, transparent)`, color: tone }}
            >
              <Sparkles size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="healthcheck-fix-title" className="text-[16px] font-semibold text-fg">
                  Fix this rule
                </h2>
                <SeverityBadge severity={rule.severity} />
              </div>
              <p className="mt-0.5 text-[13px] text-muted">{rule.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:bg-card-hi hover:text-fg"
          >
            <X size={15} />
          </button>
        </header>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div
            className="rounded-xl border border-line bg-card-hi p-4 text-[13px] leading-relaxed text-fg"
            style={{ borderLeft: `3px solid ${tone}` }}
          >
            <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
              Recommended fix
            </p>
            {rule.recommendation || "No specific recommendation is available."}
          </div>

          {hasAffectedAssets ? (
            <DeleteAffectedItemsModal
              rule={rule}
              selection={selection}
              onClose={onClose}
              onDeleted={onDeleted}
              footerAction={(selectedAssets) => fixWithAIButton(selectedAssets)}
              embedded
            />
          ) : (
            <div className="mt-5 flex justify-end">{fixWithAIButton()}</div>
          )}

          <p className="mt-4 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck size={13} className="mt-0.5 shrink-0 text-accent" />
            {rule.id === "HC_MR_014"
              ? "Select the large Custom HTML tags you want to optimize. Their complete HTML source will be included in your Claude prompt. GTM will not be changed."
              : rule.id === "HC_HR_005"
                ? "Selected Custom HTML source will be included in a prompt for Claude to generate a try/catch-safe version. GTM will not be changed."
                : "Claude will review the selected finding and suggest a fix. It will not change your GTM container."}
          </p>

          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-(--danger)/25 bg-(--danger)/8 px-3 py-2 text-[12px] text-(--danger)">
              {error}
            </p>
          )}
          {aiSuggestion && (
            <div className="mt-4 rounded-xl border border-accent/20 bg-accent-soft p-3.5">
              <p className="mb-1 text-[12px] font-semibold text-fg">Claude prompt status</p>
              <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted">{aiSuggestion}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function DeleteAffectedItemsModal({
  rule,
  selection,
  onClose,
  onDeleted,
  embedded = false,
  footerAction,
}: {
  rule: HealthCheckResult;
  selection: GtmSelection;
  onClose: () => void;
  onDeleted: () => Promise<void>;
  embedded?: boolean;
  footerAction?: (selectedAssets: HealthCheckAsset[]) => ReactNode;
}) {
  const assets = getRuleAffectedAssets(rule);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAssets = assets.filter((asset) => selected.has(`${asset.resourceType}:${asset.id ?? itemName(asset.item)}`));

  const handleDelete = async () => {
    if (selectedAssets.length === 0) return;
    if (!selection.accountId || !selection.containerId || !selection.workspaceId) {
      setError("Select an account, container, and workspace before deleting.");
      return;
    }

    setDeleting(true);
    setError(null);
    let deletedCount = 0;
    try {
      const inventoryByType = new Map<GtmResourceType, Record<string, unknown>[]>();
      const getInventory = async (resourceType: GtmResourceType) => {
        const cached = inventoryByType.get(resourceType);
        if (cached) return cached;

        const query = new URLSearchParams({
          accountId: selection.accountId!,
          containerId: selection.containerId!,
          workspaceId: selection.workspaceId!,
        });

        const response = await fetch(`/api/auth/gtm/${resourceType}?${query}`);
        const data = (await response.json().catch(() => null)) as | Record<string, unknown> | null;
        if (!response.ok || !data) {
          throw new Error(typeof data?.error === "string" ? data.error : `Could not load ${resourceType} from the selected GTM workspace.`);
        }

        const listKey = resourceType === "tags" ? "tag" : resourceType === "triggers" ? "trigger" : "variable";
        const inventory = data[listKey];
        if (!Array.isArray(inventory)) {
          throw new Error(`The GTM ${resourceType} list response was invalid.`);
        }
        const records = inventory.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null && !Array.isArray(item));
        inventoryByType.set(resourceType, records);
        return records;
      };

      const resolvedAssets: {
        item: GtmAffectedItem;
        resourceType: GtmResourceType;
        id: string;
      }[] = [];

      for (const asset of selectedAssets) {
        let id = asset.id;
        if (!id) {
          const idField = asset.resourceType === "tags" ? "tagId" : asset.resourceType === "triggers" ? "triggerId" : "variableId";
          const matches = (await getInventory(asset.resourceType)).filter(
            (record) => record.name === itemName(asset.item)
          );
          const ids = matches
            .map((record) => record[idField])
            .filter((candidate): candidate is string | number => typeof candidate === "string" || typeof candidate === "number").map(String);
          if (ids.length !== 1 || !ids[0]) {
            throw new Error(
              ids.length > 1
                ? `More than one ${asset.resourceType.slice(0, -1)} is named "${itemName(asset.item)}".`
                : `Could not find "${itemName(asset.item)}" in the selected GTM workspace.`
            );
          }
          id = ids[0];
        }

        resolvedAssets.push({ item: asset.item, resourceType: asset.resourceType, id });
      }

      for (const asset of resolvedAssets) {
        const idParam = asset.resourceType === "tags" ? "tagId" : asset.resourceType === "triggers" ? "triggerId" : "variableId";
        const query = new URLSearchParams({
          accountId: selection.accountId,
          containerId: selection.containerId,
          workspaceId: selection.workspaceId,
          [idParam]: asset.id,
        });
        const response = await fetch(`/api/auth/gtm/${asset.resourceType}?${query}`, { method: "DELETE" });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.success) {
          const details = data?.details?.error?.message || data?.details?.error_description || data?.details?.message || (typeof data?.details === "string" ? data.details : null);
          throw new Error(
            details
              ? `${data?.error || `Could not delete ${itemName(asset.item)}.`} ${details}`
              : data?.error || `Could not delete ${itemName(asset.item)}.`
          );
        }
        deletedCount += 1;
      }

      await onDeleted();
      onClose();
    } catch (deleteError) {
      if (deletedCount > 0) await onDeleted();
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete the selected GTM assets."
      );
    } finally {
      setDeleting(false);
    }
  };

  const allKeys = assets.map((asset) => `${asset.resourceType}:${asset.id ?? itemName(asset.item)}`);
  const allSelected = allKeys.length > 0 && allKeys.every((key) => selected.has(key));
  const readOnly = isReadOnlyAccess();

  const assetSelection = (
    <>
      {!embedded && (
        <p className="mt-3 text-[12px] text-(--danger)">
          Select the assets to delete. This changes the GTM workspace.
        </p>
      )}

      {/* LIST HEADER */}
      <div className={`${embedded ? "mt-6" : "mt-4"} flex items-center justify-between`}>
        <div className="flex items-center gap-2">
          <h3 className="text-[13px] font-semibold text-fg">Affected items</h3>
          <span className="rounded-full bg-card-hi px-2 py-0.5 font-mono text-[11px] text-muted">{assets.length}</span>
        </div>
        <button
          type="button"
          disabled={deleting}
          onClick={() => setSelected(allSelected ? new Set() : new Set(allKeys))}
          className="text-[12px] font-medium text-accent hover:underline disabled:opacity-50"
        >
          {allSelected ? "Clear selection" : "Select all"}
        </button>
      </div>

      {/* ITEMS */}
      <div className="mt-3 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
        {assets.map((asset) => {
          const key = `${asset.resourceType}:${asset.id ?? itemName(asset.item)}`;
          const checked = selected.has(key);

          return (
            <label
              key={key}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[12.5px] text-fg transition-colors ${checked ? "border-accent/40 bg-accent-soft" : "border-line bg-card hover:border-edge hover:bg-card-hi"}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={deleting}
                onChange={() =>
                  setSelected((previous) => {
                    const next = new Set(previous);
                    if (checked) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
                className="h-4 w-4 shrink-0 accent-(--accent)"
              />
              <span className="min-w-0 flex-1 break-all leading-snug">{itemName(asset.item)}</span>
              <span className="shrink-0 rounded-md bg-card-hi px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wide text-muted">
                {asset.resourceType.slice(0, -1)}
              </span>
              <GtmItemLink
                item={{ ...asset.item, id: asset.id ?? asset.item.id }}
                resourceType={asset.resourceType}
                selection={selection}
                showIcon={false}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-card-hi hover:text-accent"
              >
                <ExternalLink size={12} />
              </GtmItemLink>
            </label>
          );
        })}
      </div>

      {selectedAssets.some((asset) => asset.resourceType === "variables") && (
        <p className="mt-3 rounded-lg border border-(--warn)/25 bg-(--warn)/8 px-3 py-2 text-[12px] text-(--warn)" role="status">
          Deleting a variable may affect attached tags or triggers. Review affected items before continuing.
        </p>
      )}
      {selectedAssets.some((asset) => asset.resourceType === "triggers") && (
        <p className="mt-3 rounded-lg border border-(--warn)/25 bg-(--warn)/8 px-3 py-2 text-[12px] text-(--warn)" role="status">
          Deleting a trigger may affect attached tags. Review affected items before continuing.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-(--danger)/25 bg-(--danger)/8 px-3 py-2 text-[12px] text-(--danger)">
          {error}
        </p>
      )}

      {/* FOOTER */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <span className="text-[12px] text-muted">
          {selectedAssets.length === 0 ? "Nothing selected" : `${selectedAssets.length} selected`}
        </span>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {!embedded && (
            <button type="button" onClick={onClose} disabled={deleting} className="btn-secondary">
              Cancel
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || selectedAssets.length === 0}
              className="btn-secondary inline-flex items-center gap-2 border-(--danger)/30 text-(--danger) hover:bg-(--danger)/10 disabled:opacity-40"
            >
              {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              {deleting ? "Deleting…" : `Delete selected (${selectedAssets.length})`}
            </button>
          )}
          {embedded && footerAction?.(selectedAssets)}
        </div>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div>{assetSelection}</div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="healthcheck-delete-title"
        className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-card p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-(--danger)/10 text-(--danger)">
              <Trash2 size={18} />
            </span>
            <div className="min-w-0">
              <h2 id="healthcheck-delete-title" className="text-[16px] font-semibold text-fg">
                Delete affected GTM assets
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">{rule.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:bg-card-hi hover:text-fg"
          >
            <X size={15} />
          </button>
        </div>
        {assetSelection}
      </section>
    </div>
  );
}

type TableFilter = "all" | "failed" | "passed";

function HealthCheckTable({
  results,
  passedCount,
  failedCount,
  selection,
  onDeleted,
  onFixWithAI,
}: {
  results: HealthCheckResult[];
  passedCount: number;
  failedCount: number;
  selection: GtmSelection;
  onDeleted: () => Promise<void>;
  onFixWithAI: HealthCheckFixHandler;
}) {
  const [filter, setFilter] = useState<TableFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fixRule, setFixRule] = useState<HealthCheckResult | null>(null);
  const [deleteRule, setDeleteRule] = useState<HealthCheckResult | null>(null);

  const filtered = results.filter((result) => {
    if (filter === "failed") return !result.passed;
    if (filter === "passed") return result.passed;
    return true;
  });

  const toggleRow = (result: HealthCheckResult) => {
    if (!rowHasDetail(result)) return;
    setExpandedId((previous) => (previous === result.id ? null : result.id));
  };

  const tabs: {
    key: TableFilter;
    label: string;
    count: number;
    tone: "neutral" | "danger" | "accent";
  }[] = [
      { key: "all", label: "All", count: results.length, tone: "neutral" },
      { key: "failed", label: "Failed", count: failedCount, tone: "danger" },
      { key: "passed", label: "Passed", count: passedCount, tone: "accent" },
    ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[14px] font-semibold text-fg">All checks</h3>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-card-hi p-1">
          {tabs.map((tab) => {
            const active = filter === tab.key;
            const base = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors";
            const activeClass = tab.tone === "danger" ? "bg-(--danger)/10 text-(--danger)" : tab.tone === "accent" ? "bg-accent-soft text-accent" : "bg-card text-fg shadow-sm";
            const idleClass = "text-muted hover:text-fg";

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`${base} ${active ? activeClass : idleClass}`}
              >
                {tab.label}
                <span className="font-mono text-[11px] opacity-70">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-card-hi">
                <th className="w-8 px-3 py-2.5" />
                <th className="w-23 px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  ID
                </th>
                <th className="px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  Check
                </th>
                <th className="w-27.5 px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  Severity
                </th>
                <th className="w-23 px-3 py-2.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  Affected
                </th>
                <th className="w-20 px-3 py-2.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  Status
                </th>
                <th className="w-40 px-3 py-2.5 text-right text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((result) => (
                <FragmentRow
                  key={result.id}
                  result={result}
                  detail={rowHasDetail(result)}
                  expanded={expandedId === result.id}
                  affected={affectedItemCount(result)}
                  onToggle={() => toggleRow(result)}
                  onFix={() => setFixRule(result)}
                  onDelete={() => setDeleteRule(result)}
                />
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-[13px] text-muted"
                  >
                    No checks in this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-3 text-[12px] text-faint">
        Tip: click a row to see the fix and affected items.
      </p>
      {fixRule && (
        <FixThisModal
          rule={fixRule}
          onClose={() => setFixRule(null)}
          onFixWithAI={onFixWithAI}
          selection={selection}
          onDeleted={onDeleted}
        />
      )}
      {deleteRule && (
        <DeleteAffectedItemsModal
          rule={deleteRule}
          selection={selection}
          onClose={() => setDeleteRule(null)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}

function FragmentRow({
  result,
  detail,
  expanded,
  affected,
  onToggle,
  onFix,
  onDelete,
}: {
  result: HealthCheckResult;
  detail: boolean;
  expanded: boolean;
  affected: number;
  onToggle: () => void;
  onFix: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={`border-t border-line transition-colors ${detail ? "cursor-pointer hover:bg-card-hi" : ""} ${expanded ? "bg-card-hi" : ""}`}
      >
        <td className="px-3 py-3 align-top">
          {detail ? (
            expanded ? (
              <ChevronDown size={14} className="text-muted" />
            ) : (
              <ChevronRight size={14} className="text-faint" />
            )
          ) : null}
        </td>

        <td className="px-3 py-3 align-top">
          <span className="font-mono text-[11.5px] text-faint">
            {result.id}
          </span>
        </td>

        <td className="px-3 py-3 align-top">
          <RuleTitleWithTooltip
            title={result.title}
            description={result.description}
          />
          {result.description && (
            <p className="mt-0.5 line-clamp-1 text-[12px] leading-relaxed text-muted">
              {result.description}
            </p>
          )}
        </td>

        <td className="px-3 py-3 align-top">
          <SeverityBadge severity={result.severity} />
        </td>

        <td className="px-3 py-3 text-center align-top">
          {affected > 0 ? (
            <span className="inline-flex min-w-5.5 items-center justify-center rounded-md border border-(--danger)/20 bg-(--danger)/10 px-1.5 py-0.5 font-mono text-[11.5px] text-(--danger)">
              {affected}
            </span>
          ) : (
            <span className="text-[12px] text-faint">—</span>
          )}
        </td>
        <td className="px-3 py-3 text-right align-top">
          {!result.passed && (
            <div className="inline-flex items-center gap-2">
              {result.recommendation && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    event.stopPropagation();
                    onFix();
                  }}
                  className="btn-secondary inline-flex whitespace-nowrap px-3! py-1.5! text-[11.5px]"
                >
                  Fix this
                </button>
              )}
              {!result.recommendation &&
                !isReadOnlyAccess() &&
                getRuleAffectedAssets(result).some((asset) => asset.id) && (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDelete();
                    }}
                    className="btn-secondary inline-flex whitespace-nowrap border-(--danger)/30 px-3! py-1.5! text-[11.5px] text-(--danger)"
                  >
                    Delete
                  </button>
                )}
            </div>
          )}
        </td>

        <td className="px-3 py-3 text-center align-top">
          {result.passed ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent">
              <CheckCircle size={13} />
              Pass
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-(--danger)">
              <XCircle size={13} />
              Fail
            </span>
          )}
        </td>
      </tr>

      {detail && expanded && (
        <tr className="border-t border-line bg-card-hi">
          <td />
          <td colSpan={6} className="px-3 pb-5 pt-1 align-top">
            {result.description && (
              <p className="max-w-2xl text-[13px] leading-relaxed text-muted">
                {result.description}
              </p>
            )}

            {result.recommendation && (
              <div className="mt-3 w-fit max-w-2xl rounded-md border border-(--danger)/20 bg-(--danger)/8 px-3 py-2 text-[12.5px] text-(--danger)">
                <span className="font-semibold">Fix:</span>{" "}
                {result.recommendation}
              </div>
            )}

            <AffectedList label="Affected Tags" items={result.affectedTags} resourceType="tags" />
            <AffectedList label="Affected Triggers" items={result.affectedTriggers} resourceType="triggers" />
            <AffectedList label="Affected Variables" items={result.affectedVariables} resourceType="variables" />
            <AffectedList label="Unused Tags" items={result.unusedTags} resourceType="tags" />
            <AffectedList label="Unused Triggers" items={result.unusedTriggers} resourceType="triggers" />
            <AffectedList label="Unused Variables" items={result.unusedVariables} resourceType="variables" />

            <AffectedList label={result.passed ? "Checked tags — passed" : "Other tags checked — no issue"} items={result.passedTags} resourceType="tags" total={result.passedCounts?.tags} tone="pass" />
            <AffectedList label={result.passed ? "Checked triggers — passed" : "Other triggers checked — no issue"} items={result.passedTriggers} resourceType="triggers" total={result.passedCounts?.triggers} tone="pass" />
            <AffectedList label={result.passed ? "Checked variables — passed" : "Other variables checked — no issue"} items={result.passedVariables} resourceType="variables" total={result.passedCounts?.variables} tone="pass" />
          </td>
        </tr>
      )}
    </>
  );
}

/* =====================================================
   SMALL COMPONENTS
===================================================== */

function Badge({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-line text-[12.5px] text-muted">
      <span className="text-accent">{icon}</span>
      {label}
    </span>
  );
}

/** Circular score shown in the report header. */
function ScoreRing({ score, grade, color }: { score: number; grade: string; color: string }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, score));

  return (
    <div className="relative h-28 w-28 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={radius} fill="none" strokeWidth="6" stroke="currentColor" className="text-fg opacity-10" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[26px] font-semibold leading-none tracking-[-0.03em] text-fg">
          {pct}
          <span className="ml-0.5 text-[12px] text-faint">%</span>
        </span>
        <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color }}>
          Grade {grade}
        </span>
      </div>
    </div>
  );
}

/** Small count chip used in the report header. */
function StatChip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] text-muted"
      style={{
        background: `color-mix(in srgb, ${color} 8%, transparent)`,
        borderColor: `color-mix(in srgb, ${color} 22%, transparent)`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
      <span className="font-mono text-[12px] font-semibold text-fg">{value}</span>
    </span>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const tone = severityTone(severity);

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]"
      style={{
        background: `color-mix(in srgb, ${tone} 10%, transparent)`,
        color: tone,
        borderColor: `color-mix(in srgb, ${tone} 25%, transparent)`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} />
      {severity}
    </span>
  );
}

function AffectedList({
  label,
  items,
  resourceType = "tags",
  total,
  tone = "issue",
}: {
  label: string;
  items?: GtmAffectedItem[];
  resourceType?: GtmResourceType;
  total?: number;
  tone?: "issue" | "pass";
}) {
  const [showAll, setShowAll] = useState(false);
  const selection = useGtmSelection();
  if (!items || items.length === 0) return null;

  const LIMIT = 12;
  const visibleItems = showAll ? items : items.slice(0, LIMIT);
  const hiddenCount = items.length - visibleItems.length;
  const chip =
    tone === "pass"
      ? "inline-flex items-center rounded-md border border-line bg-card px-2.5 py-1 text-[11.5px] text-fg"
      : "inline-flex items-center rounded-md border border-(--danger)/20 bg-(--danger)/8 px-2.5 py-1 text-[11.5px] text-fg";

  return (
    <div className="mt-4">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}{typeof total === "number" ? ` (${total})` : ""}
      </h4>

      <div className="flex flex-wrap gap-2">
        {visibleItems.map((item, index) => {
          const content = itemName(item);
          const key = `${item.id ?? getGtmResourceId(item, resourceType) ?? content}-${index}`;
          return (
            <GtmItemLink key={key} item={item} resourceType={resourceType} selection={selection} className={chip}>
              {content}
              {item.detail && <span className="ml-1.5 font-mono text-[10.5px] opacity-70">→ {item.detail}</span>}
            </GtmItemLink>
          );
        })}

        {!showAll && items.length > LIMIT && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowAll(true);
            }}
            className="rounded-md border border-line px-3 py-1.5 text-xs text-muted hover:text-fg"
          >
            Show {items.length - LIMIT} more
          </button>
        )}

        {hiddenCount > 0 && showAll && <span className="px-2 py-1.5 text-xs text-faint">+{hiddenCount} not listed</span>}
      </div>
    </div>
  );
}

function FeatureCard({ icon, accent, title, body }: { icon: ReactNode; accent: string; title: string; body: string }) {
  return (
    <div className="bg-card p-6 rounded-xl border border-line transition-all hover:border-edge hover:bg-card-hi">
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
        style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}
      >
        {icon}
      </div>

      <h4 className="text-[15px] font-semibold text-fg mb-1.5">{title}</h4>
      <p className="text-[13px] text-muted leading-relaxed">{body}</p>
    </div>
  );
}