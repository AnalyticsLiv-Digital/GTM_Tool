import { gtmList, type GtmListResult } from "@/lib/gtm/list";
import {
  accountIdField,
  containerIdField,
  workspaceIdField,
} from "@/lib/gtm/schemas";

const GTM_API_BASE = "https://tagmanager.googleapis.com/tagmanager/v2";

export type ExportSource = "workspace" | "live";

export type GtmContainerExport = {
  exportFormatVersion: 2;
  exportTime: string;
  containerVersion: Record<string, unknown>;
};

export type ExportContainerResult = {
  data: GtmContainerExport;
  source: ExportSource;
  publicId: string | null;
  containerName: string | null;
  truncated: boolean;
  warnings: string[];
};

export class GtmExportError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 500, details?: unknown) {
    super(message);
    this.name = "GtmExportError";
    this.status = status;
    this.details = details;
  }
}

type ResourceSpec = {
  endpoint: string;
  listKey: string;
  outputKey: string;
  required: boolean;
  serverOnly?: boolean;
};

const WORKSPACE_RESOURCES: ResourceSpec[] = [
  { endpoint: "tags", listKey: "tag", outputKey: "tag", required: true },
  { endpoint: "triggers", listKey: "trigger", outputKey: "trigger", required: true },
  { endpoint: "variables", listKey: "variable", outputKey: "variable", required: true },
  { endpoint: "folders", listKey: "folder", outputKey: "folder", required: false },
  {
    endpoint: "built_in_variables",
    listKey: "builtInVariable",
    outputKey: "builtInVariable",
    required: false,
  },
  {
    endpoint: "templates",
    listKey: "template",
    outputKey: "customTemplate",
    required: false,
  },
  { endpoint: "zones", listKey: "zone", outputKey: "zone", required: false },
  {
    endpoint: "gtag_config",
    listKey: "gtagConfig",
    outputKey: "gtagConfig",
    required: false,
  },
  {
    endpoint: "clients",
    listKey: "client",
    outputKey: "client",
    required: false,
    serverOnly: true,
  },
  {
    endpoint: "transformations",
    listKey: "transformation",
    outputKey: "transformation",
    required: false,
    serverOnly: true,
  },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWorkspaceListWithRetry(
  url: string,
  accessToken: string,
  listKey: string
) {
  const retryDelays = [1000, 2000];
  let result = await gtmList<Record<string, unknown>>({
    url,
    accessToken,
    listKey,
    options: { deadlineMs: 15_000, maxPages: 50 },
  });

  for (const delay of retryDelays) {
    if (!result.error || (result.error.status !== 429 && result.error.status !== 503)) {
      break;
    }
    await sleep(delay);
    result = await gtmList<Record<string, unknown>>({
      url,
      accessToken,
      listKey,
      options: { deadlineMs: 15_000, maxPages: 50 },
    });
  }

  return result;
}

function formatExportTime(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 19);
}

function validateIds(params: {
  accountId: string;
  containerId: string;
  workspaceId?: string;
  source: ExportSource;
}) {
  if (!accountIdField.safeParse(params.accountId).success) {
    throw new GtmExportError("Invalid accountId.", 400);
  }
  if (!containerIdField.safeParse(params.containerId).success) {
    throw new GtmExportError("Invalid containerId.", 400);
  }
  if (
    params.source === "workspace" &&
    (!params.workspaceId || !workspaceIdField.safeParse(params.workspaceId).success)
  ) {
    throw new GtmExportError(
      "A valid workspaceId is required when exporting from a workspace.",
      400
    );
  }
}

async function fetchJson(
  url: string,
  accessToken: string
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body };
}

function extractApiErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const nested = record.error;
    if (nested && typeof nested === "object") {
      const msg = (nested as Record<string, unknown>).message;
      if (typeof msg === "string" && msg.trim()) return msg;
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message;
    }
  }
  return fallback;
}

async function exportLiveVersion(
  accountId: string,
  containerId: string,
  accessToken: string
): Promise<ExportContainerResult> {
  const url = `${GTM_API_BASE}/accounts/${accountId}/containers/${containerId}/versions:live`;
  const res = await fetchJson(url, accessToken);

  if (!res.ok || !res.body || typeof res.body !== "object") {
    const message =
      res.status === 404
        ? "No published (live) version exists for this container. Export from an active workspace instead."
        : extractApiErrorMessage(res.body, "Failed to fetch live container version.");
    throw new GtmExportError(message, res.status || 502, res.body);
  }

  const containerVersion = res.body as Record<string, unknown>;
  const container =
    containerVersion.container && typeof containerVersion.container === "object"
      ? (containerVersion.container as Record<string, unknown>)
      : null;

  return {
    data: {
      exportFormatVersion: 2,
      exportTime: formatExportTime(new Date()),
      containerVersion,
    },
    source: "live",
    publicId: typeof container?.publicId === "string" ? container.publicId : null,
    containerName: typeof container?.name === "string" ? container.name : null,
    truncated: false,
    warnings: [],
  };
}

async function exportWorkspaceContainer(
  accountId: string,
  containerId: string,
  workspaceId: string,
  accessToken: string
): Promise<ExportContainerResult> {
  const containerUrl = `${GTM_API_BASE}/accounts/${accountId}/containers/${containerId}`;
  const workspaceBase = `${containerUrl}/workspaces/${workspaceId}`;

  const coreSpecs = WORKSPACE_RESOURCES.filter((spec) => spec.required);
  const optionalStandardSpecs = WORKSPACE_RESOURCES.filter(
    (spec) => !spec.required && !spec.serverOnly
  );
  const serverOnlySpecs = WORKSPACE_RESOURCES.filter((spec) => spec.serverOnly);

  // Run container metadata and core workspace resources together first to minimize latency,
  // while keeping concurrency bounded to avoid GTM API burst quota (429) errors.
  const [containerRes, ...coreResults] = await Promise.all([
    fetchJson(containerUrl, accessToken),
    ...coreSpecs.map((spec) =>
      fetchWorkspaceListWithRetry(
        `${workspaceBase}/${spec.endpoint}`,
        accessToken,
        spec.listKey
      )
    ),
  ]);

  if (!containerRes.ok) {
    throw new GtmExportError(
      extractApiErrorMessage(containerRes.body, "Failed to fetch GTM container metadata."),
      containerRes.status || 502,
      containerRes.body
    );
  }

  const container =
    containerRes.body && typeof containerRes.body === "object"
      ? (containerRes.body as Record<string, unknown>)
      : null;

  const usageContext = Array.isArray(container?.usageContext)
    ? container.usageContext.map((item) => String(item).toLowerCase())
    : [];
  const isServerContainer = usageContext.includes("server");

  const remainingSpecs = isServerContainer
    ? [...optionalStandardSpecs, ...serverOnlySpecs]
    : optionalStandardSpecs;

  const activeSpecs = [...coreSpecs, ...remainingSpecs];
  const resourceResults: GtmListResult<Record<string, unknown>>[] = [...coreResults];

  for (let i = 0; i < remainingSpecs.length; i += 4) {
    const batch = remainingSpecs.slice(i, i + 4);
    const batchResults = await Promise.all(
      batch.map((spec) =>
        fetchWorkspaceListWithRetry(
          `${workspaceBase}/${spec.endpoint}`,
          accessToken,
          spec.listKey
        )
      )
    );
    resourceResults.push(...batchResults);
  }

  const containerVersion: Record<string, unknown> = {
    path: `accounts/${accountId}/containers/${containerId}/versions/0`,
    accountId,
    containerId,
    containerVersionId: "0",
    ...(container ? { container } : {}),
  };

  const warnings: string[] = [];
  let truncated = false;

  activeSpecs.forEach((spec, idx) => {
    const result = resourceResults[idx];

    if (result.error && result.items.length === 0) {
      if (result.error.status === 401 || result.error.status === 403 || spec.required) {
        throw new GtmExportError(
          extractApiErrorMessage(
            result.error.body,
            `Failed to fetch workspace ${spec.endpoint}.`
          ),
          result.error.status || 502,
          result.error.body
        );
      }
      if (result.error.status !== 400 && result.error.status !== 404) {
        truncated = true;
        warnings.push(`Workspace ${spec.endpoint} could not be fetched (HTTP ${result.error.status}).`);
      }
      return;
    }

    if (result.truncated || result.error) {
      truncated = true;
      warnings.push(
        `Workspace ${spec.endpoint} list may be incomplete (${result.items.length} loaded across ${result.pages} page(s)).`
      );
    }

    if (spec.required || result.items.length > 0) {
      containerVersion[spec.outputKey] = result.items;
    }
  });

  containerVersion.fingerprint =
    typeof container?.fingerprint === "string" ? container.fingerprint : String(Date.now());

  return {
    data: {
      exportFormatVersion: 2,
      exportTime: formatExportTime(new Date()),
      containerVersion,
    },
    source: "workspace",
    publicId: typeof container?.publicId === "string" ? container.publicId : null,
    containerName: typeof container?.name === "string" ? container.name : null,
    truncated,
    warnings,
  };
}

/**
 * Fetches a GTM container snapshot in Google Tag Manager's standard v2 export JSON format,
 * either from the published live version (`versions:live`) or assembled from a workspace.
 */
export async function exportGtmContainer(params: {
  accountId: string;
  containerId: string;
  workspaceId?: string;
  source: ExportSource;
  accessToken: string;
}): Promise<ExportContainerResult> {
  validateIds(params);

  if (params.source === "live") {
    return exportLiveVersion(params.accountId, params.containerId, params.accessToken);
  }

  return exportWorkspaceContainer(
    params.accountId,
    params.containerId,
    params.workspaceId as string,
    params.accessToken
  );
}
