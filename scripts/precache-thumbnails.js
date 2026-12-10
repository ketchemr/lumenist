const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const {
  applyInvisibleWatermarkToRaw,
  getWatermarkConfig,
} = require("../src/lib/invisibleWatermark");

const ROOT_DIR = process.cwd();

// Load .env.local (and .env) if present so CLI matches Next.js runtime config
for (const envFile of [".env.local", ".env"]) {
  const fullEnvPath = path.join(ROOT_DIR, envFile);
  if (!fs.existsSync(fullEnvPath)) continue;
  const lines = fs.readFileSync(fullEnvPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const PHOTOS_JSON = path.join(ROOT_DIR, "data", "photos.json");
const THUMB_DIR = path.join(ROOT_DIR, ".thumbnails");
const PUBLIC_PREVIEW_MAX_WIDTH = 600;

if (!fs.existsSync(THUMB_DIR)) {
  fs.mkdirSync(THUMB_DIR, { recursive: true });
}

if (!fs.existsSync(PHOTOS_JSON)) {
  console.error("photos.json not found at:", PHOTOS_JSON);
  process.exit(1);
}

// Parse optional CLI flags: --widths=600,1200,1600 --concurrency=4 --limit=N
const argv = process.argv.slice(2);
let widths = [600, 1200, 1600];
let concurrency = 4;
let limit = 0;

for (const arg of argv) {
  if (arg.startsWith("--widths=")) {
    const parsed = arg
      .slice("--widths=".length)
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 150 && n <= 2048);
    if (parsed.length > 0) widths = parsed;
  } else if (arg.startsWith("--concurrency=")) {
    const n = parseInt(arg.slice("--concurrency=".length), 10);
    if (Number.isFinite(n) && n >= 1 && n <= 16) concurrency = n;
  } else if (arg.startsWith("--limit=")) {
    const n = parseInt(arg.slice("--limit=".length), 10);
    if (Number.isFinite(n) && n > 0) limit = n;
  }
}

const wmConfig = getWatermarkConfig();
const allPhotos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf-8"));
const photos = limit > 0 ? allPhotos.slice(0, limit) : allPhotos;

console.log(`Starting thumbnail pre-caching for ${photos.length} photos...`);
console.log(`- Widths: ${widths.join(", ")}px (WebP + 600px JPEG preview)`);
console.log(
  wmConfig.enabled
    ? `- Invisible watermark: ENABLED ("${wmConfig.text}", strength=${wmConfig.strength}, minWidth=${wmConfig.minWidth}px, tag=${wmConfig.cacheTag})`
    : "- Invisible watermark: disabled (set INVISIBLE_WATERMARK_TEXT in .env.local to enable)"
);

function resolvePhotoPath(src) {
  if (!src) return null;
  const cleanSrc = decodeURIComponent(src).replace(/^\/+/, "").split("?")[0];
  const subPath = cleanSrc.startsWith("photos/")
    ? cleanSrc.slice("photos/".length)
    : cleanSrc;

  const candidateRoots = [
    path.join(ROOT_DIR, "public", "photos"),
    process.env.PHOTOS_DIR,
    process.env.LOCAL_PHOTO_DIR,
    process.env.PHOTOS_SOURCE_DIR,
  ].filter(Boolean);

  for (const root of candidateRoots) {
    const candidate = path.join(root, subPath);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return { fullPath: candidate, cleanSrc: `photos/${subPath}` };
    }
  }
  return null;
}

async function generateThumbnail(fullPath, cleanSrc, width, format) {
  const stats = fs.statSync(fullPath);
  const ext = format === "webp" ? "webp" : "jpg";
  const shouldWatermark = wmConfig.enabled && width >= wmConfig.minWidth;

  const safeKey =
    cleanSrc.replace(/[^a-zA-Z0-9_-]/g, "_") +
    `_${stats.mtimeMs}_w${width}${shouldWatermark ? wmConfig.cacheTag : ""}.${ext}`;
  const targetPath = path.join(THUMB_DIR, safeKey);

  if (fs.existsSync(targetPath)) {
    return { generated: false, path: targetPath };
  }

  let pipeline = sharp(fullPath).resize(width, null, {
    kernel: sharp.kernel.lanczos3,
    withoutEnlargement: true,
  });

  if (shouldWatermark) {
    const { data: rawRgb, info } = await pipeline
      .toColorspace("srgb")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const watermarkedRgb = await applyInvisibleWatermarkToRaw(
      rawRgb,
      info.width,
      info.height,
      wmConfig
    );

    pipeline = sharp(watermarkedRgb, {
      raw: { width: info.width, height: info.height, channels: 3 },
    });
  }

  const isDisplayTier = width > PUBLIC_PREVIEW_MAX_WIDTH;
  if (format === "webp") {
    pipeline = pipeline.webp({ quality: isDisplayTier ? 88 : 82, effort: 4 });
  } else {
    pipeline = pipeline.jpeg({ quality: isDisplayTier ? 90 : 85, mozjpeg: true });
  }

  await pipeline.toFile(targetPath);
  return { generated: true, path: targetPath };
}

async function run() {
  let generatedCount = 0;
  let skippedCount = 0;
  let missingFiles = 0;

  const tasks = [];
  for (const photo of photos) {
    const resolved = resolvePhotoPath(photo.imageDesktop);
    if (!resolved) {
      missingFiles++;
      continue;
    }

    for (const w of widths) {
      tasks.push({ fullPath: resolved.fullPath, cleanSrc: resolved.cleanSrc, width: w, format: "webp" });
      if (w === 600) {
        tasks.push({ fullPath: resolved.fullPath, cleanSrc: resolved.cleanSrc, width: w, format: "jpg" });
      }
    }
  }

  const totalTasks = tasks.length;
  console.log(`Queued ${totalTasks} thumbnail targets (concurrency=${concurrency}).`);

  let currentIndex = 0;
  async function worker() {
    while (currentIndex < tasks.length) {
      const taskIndex = currentIndex++;
      const task = tasks[taskIndex];
      try {
        const res = await generateThumbnail(task.fullPath, task.cleanSrc, task.width, task.format);
        if (res.generated) {
          generatedCount++;
        } else {
          skippedCount++;
        }
      } catch (err) {
        console.error(`\nError generating ${task.cleanSrc} (w=${task.width}):`, err.message);
      }

      if ((taskIndex + 1) % 25 === 0 || taskIndex === tasks.length - 1) {
        const pct = (((taskIndex + 1) / totalTasks) * 100).toFixed(1);
        process.stdout.write(
          `\rProgress: ${taskIndex + 1}/${totalTasks} (${pct}%) - Created: ${generatedCount}, Cached: ${skippedCount}`
        );
      }
    }
  }

  const workers = Array.from({ length: concurrency }, () => worker());
  await Promise.all(workers);

  console.log(`\n\nThumbnail pre-warming completed!`);
  console.log(`- Newly generated: ${generatedCount}`);
  console.log(`- Already cached: ${skippedCount}`);
  if (missingFiles > 0) {
    console.log(`- Source files missing: ${missingFiles}`);
  }
}

run().catch((err) => {
  console.error("Fatal pre-warm error:", err);
  process.exit(1);
});
