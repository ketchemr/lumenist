import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import sharp from "sharp";
import { PhotoSize } from "@/types/photo";
import { getSettings } from "@/lib/settings";

const execFileAsync = promisify(execFile);

export interface SavedImageResult {
  filename: string;
  filePath: string;
  size: PhotoSize;
  fullSize?: {
    width: number;
    height: number;
  };
}

/**
 * Determines the canonical output extension for an uploaded image.
 * Preserves jpg, png, webp, avif, gif; converts tiff/other to jpg for universal browser support.
 */
export function resolveImageExtension(originalName: string, mimeType?: string): string {
  const ext = path.extname(originalName || "").toLowerCase();
  if (ext === ".png" || mimeType === "image/png") return ".png";
  if (ext === ".webp" || mimeType === "image/webp") return ".webp";
  if (ext === ".avif" || mimeType === "image/avif") return ".avif";
  if (ext === ".gif" || mimeType === "image/gif") return ".gif";
  return ".jpg";
}

/**
 * Saves an uploaded image buffer in its appropriate format, resizing if either side
 * exceeds the configured max upload dimension (default 1600px; GIFs are written as-is).
 * When downsized, `fullSize` preserves the original master dimensions.
 */
export async function saveUploadedImage(options: {
  buffer: Buffer;
  originalName: string;
  mimeType?: string;
  photoID: string;
  targetFolder: string;
  maxDimension?: number;
}): Promise<SavedImageResult> {
  const { buffer, originalName, mimeType, photoID, targetFolder } = options;
  const maxDim =
    options.maxDimension && options.maxDimension >= 400
      ? Math.round(options.maxDimension)
      : getSettings().maxUploadDimension || 1600;
  const outExt = resolveImageExtension(originalName, mimeType);
  const filename = `${photoID}${outExt}`;
  const filePath = path.join(targetFolder, filename);

  const sharpInstance = sharp(buffer);
  const imgMeta = await sharpInstance.metadata();
  const isRotated = Boolean(
    imgMeta.orientation && imgMeta.orientation >= 5 && imgMeta.orientation <= 8
  );
  const origWidth = (isRotated ? imgMeta.height : imgMeta.width) || 1600;
  const origHeight = (isRotated ? imgMeta.width : imgMeta.height) || 1067;

  let savedWidth = origWidth;
  let savedHeight = origHeight;
  let fullSize: { width: number; height: number } | undefined;

  const inputExt = path.extname(originalName || "").toLowerCase();
  const needsConversion = inputExt === ".tif" || inputExt === ".tiff" || mimeType === "image/tiff";
  const needsResize = origWidth > maxDim || origHeight > maxDim;

  if (outExt === ".gif") {
    fs.writeFileSync(filePath, buffer);
  } else if (needsResize || needsConversion) {
    let pipeline = sharp(buffer).rotate();
    if (needsResize) {
      pipeline = pipeline.resize({
        width: maxDim,
        height: maxDim,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    if (outExt === ".png") {
      pipeline = pipeline.png({ compressionLevel: 8 });
    } else if (outExt === ".webp") {
      pipeline = pipeline.webp({ quality: 90 });
    } else if (outExt === ".avif") {
      pipeline = pipeline.avif({ quality: 82 });
    } else {
      pipeline = pipeline.jpeg({ quality: 92, mozjpeg: true });
    }
    const info = await pipeline.toFile(filePath);
    savedWidth = info.width || savedWidth;
    savedHeight = info.height || savedHeight;
    if (needsResize && (origWidth > savedWidth || origHeight > savedHeight)) {
      fullSize = { width: origWidth, height: origHeight };
    }
  } else {
    fs.writeFileSync(filePath, buffer);
  }

  const orientation: "horizontal" | "vertical" | "square" =
    savedWidth === savedHeight
      ? "square"
      : savedHeight > savedWidth
      ? "vertical"
      : "horizontal";
  const aspectRatio = parseFloat((savedWidth / savedHeight).toFixed(3));
  const size: PhotoSize = { width: savedWidth, height: savedHeight, aspectRatio, orientation };

  return { filename, filePath, size, fullSize };
}

/**
 * Attempts to extract a poster JPEG frame from a video file using ffmpeg if installed.
 */
export async function extractVideoPosterWithFfmpeg(
  videoPath: string,
  outputPosterPath: string
): Promise<boolean> {
  const attempts = ["00:00:01", "00:00:00"];
  for (const timestamp of attempts) {
    try {
      await execFileAsync(
        "ffmpeg",
        ["-y", "-ss", timestamp, "-i", videoPath, "-frames:v", "1", "-q:v", "2", outputPosterPath],
        { timeout: 30000 }
      );
      if (fs.existsSync(outputPosterPath) && fs.statSync(outputPosterPath).size > 0) {
        return true;
      }
    } catch {
      // Try next timestamp or fail gracefully if ffmpeg is not installed
    }
  }
  return false;
}

/**
 * Fetches a remote poster image (e.g. YouTube thumbnail) and saves it to disk.
 */
export async function fetchRemotePosterImage(
  urls: string[],
  photoID: string,
  targetFolder: string
): Promise<SavedImageResult | null> {
  for (const url of urls) {
    if (!url) continue;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      if (buf.length < 1000) continue;
      return await saveUploadedImage({
        buffer: buf,
        originalName: `${photoID}.jpg`,
        mimeType: "image/jpeg",
        photoID,
        targetFolder,
      });
    } catch {
      // Try next URL
    }
  }
  return null;
}
