import { NextResponse } from "next/server";
import { getValidGoogleAccessToken } from "@/lib/googleAuth";
import {
  exportGtmContainer,
  GtmExportError,
  type ExportSource,
} from "@/lib/gtm/exportContainer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^A-Za-z0-9_.-]+/g, "_").replace(/^_+|_+$/g, "");
}

function buildExportFilename(params: {
  publicId: string | null;
  containerId: string;
  source: ExportSource;
  workspaceId?: string;
}): string {
  const identifier = sanitizeFilenamePart(
    params.publicId || `container-${params.containerId}`
  );
  const scope =
    params.source === "live"
      ? "live"
      : `workspace-${sanitizeFilenamePart(params.workspaceId || "active")}`;
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `${identifier}_${scope}_${dateStamp}.json`;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId")?.trim() || "";
    const containerId = searchParams.get("containerId")?.trim() || "";
    const workspaceId = searchParams.get("workspaceId")?.trim() || undefined;
    const rawSource = searchParams.get("source")?.trim().toLowerCase();
    const downloadParam = searchParams.get("download")?.trim().toLowerCase();

    if (!accountId || !containerId) {
      return NextResponse.json(
        { error: "accountId and containerId are required" },
        { status: 400 }
      );
    }

    let source: ExportSource;
    if (!rawSource) {
      source = workspaceId ? "workspace" : "live";
    } else if (rawSource === "workspace" || rawSource === "live") {
      source = rawSource;
    } else {
      return NextResponse.json(
        { error: 'source must be "workspace" or "live"' },
        { status: 400 }
      );
    }

    const accessToken = await getValidGoogleAccessToken().catch(() => null);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Missing or expired Google access token. Please login again." },
        { status: 401 }
      );
    }

    const result = await exportGtmContainer({
      accountId,
      containerId,
      workspaceId,
      source,
      accessToken,
    });

    const isDownload = downloadParam !== "0" && downloadParam !== "false";
    const filename = buildExportFilename({
      publicId: result.publicId,
      containerId,
      source: result.source,
      workspaceId,
    });

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-GTM-Export-Source": result.source,
      "X-GTM-Export-Truncated": String(result.truncated),
    });

    if (result.warnings.length > 0) {
      headers.set(
        "X-GTM-Export-Warnings",
        result.warnings.join(" | ").replace(/[\r\n]+/g, " ").slice(0, 500)
      );
    }

    if (isDownload) {
      headers.set("Content-Disposition", `attachment; filename="${filename}"`);
    }

    return new NextResponse(JSON.stringify(result.data, null, 2), {
      status: 200,
      headers,
    });
  } catch (err: unknown) {
    if (err instanceof GtmExportError) {
      return NextResponse.json(
        { error: err.message, ...(err.details ? { details: err.details } : {}) },
        { status: err.status }
      );
    }

    console.error("GTM export-container GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
