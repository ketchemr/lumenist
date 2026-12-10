/**
 * Builds an ID-based thumbnail/display URL (`/api/thumbnail?id=...`)
 * so public pages never expose raw `/photos/...` filesystem paths
 * or full-resolution master files.
 */
export function getPhotoImageUrl(
  photo: { photoID: string; updatedAt?: number; imageDesktop?: string },
  width: number = 1600,
  format?: "webp" | "jpg"
): string {
  const params = new URLSearchParams();
  params.set("id", photo.photoID);
  params.set("w", String(width));
  if (format) {
    params.set("fmt", format);
  }

  let version = photo.updatedAt;
  if (!version && photo.imageDesktop) {
    const match = photo.imageDesktop.match(/[?&]v=(\d+)/);
    if (match) {
      version = Number(match[1]);
    }
  }
  if (version) {
    params.set("v", String(version));
  }

  return `/api/thumbnail?${params.toString()}`;
}
