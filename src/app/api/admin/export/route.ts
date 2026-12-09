import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { isAuthenticatedAdmin } from "@/lib/auth";
import { Photo } from "@/types/photo";
import { catalogToCsv } from "@/lib/bulkImport";
import { isPhotoOnlyInAll } from "@/lib/adminCatalog";

export const dynamic = "force-dynamic";

interface ExportOptions {
  format: string;
  q: string;
  album: string;
  ids: string[];
}

function loadRawCatalog(): Photo[] {
  const catalogPath = path.join(process.cwd(), "data", "photos.json");
  if (!fs.existsSync(catalogPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(catalogPath, "utf-8"));
  } catch {
    return [];
  }
}

function buildExportResponse(options: ExportOptions): NextResponse {
  const format = (options.format || "json").trim().toLowerCase();
  const q = (options.q || "").trim().toLowerCase();
  const albumFilter = (options.album || "").trim().toLowerCase();
  const ids = (options.ids || []).map((id) => String(id).trim()).filter(Boolean);

  let results = loadRawCatalog();
  let scopeLabel = "catalog";

  if (ids.length > 0) {
    const idSet = new Set(ids);
    results = results.filter((p) => idSet.has(p.photoID));
    scopeLabel = `selected-${results.length}`;
  } else {
    const hasAlbumFilter = Boolean(albumFilter && albumFilter !== "all");
    const hasSearch = Boolean(q);

    if (hasAlbumFilter) {
      if (albumFilter === "__unassigned__" || albumFilter === "__only_all__") {
        results = results.filter((p) => isPhotoOnlyInAll(p));
      } else {
        results = results.filter((p) =>
          p.categories?.some((c) => c.toLowerCase() === albumFilter)
        );
      }
    }

    if (hasSearch) {
      results = results.filter(
        (p) =>
          p.photoID.toLowerCase().includes(q) ||
          p.title.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.categories?.some((c) => c.toLowerCase().includes(q)) ||
          p.keywords?.some((k) => k.toLowerCase().includes(q)) ||
          String(p.dateTaken?.year).includes(q)
      );
    }

    if (hasAlbumFilter || hasSearch) {
      scopeLabel = `filtered-${results.length}`;
    }
  }

  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const csv = catalogToCsv(results);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="lumenist-${scopeLabel}-${stamp}.csv"`,
      },
    });
  }

  return new NextResponse(JSON.stringify(results, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="lumenist-${scopeLabel}-${stamp}.json"`,
    },
  });
}

export async function GET(req: NextRequest) {
  const isAuthed = await isAuthenticatedAdmin();
  if (!isAuthed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const idsParam = sp.get("ids") || "";
  const ids = idsParam
    ? idsParam
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    : [];

  return buildExportResponse({
    format: sp.get("format") || "json",
    q: sp.get("q") || "",
    album: sp.get("album") || "",
    ids,
  });
}

export async function POST(req: NextRequest) {
  const isAuthed = await isAuthenticatedAdmin();
  if (!isAuthed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    format?: string;
    q?: string;
    album?: string;
    ids?: string[];
  } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  return buildExportResponse({
    format: body.format || "json",
    q: body.q || "",
    album: body.album || "",
    ids: Array.isArray(body.ids) ? body.ids : [],
  });
}
