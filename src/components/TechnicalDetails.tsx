import { Photo } from "@/types/photo";
import { Camera, Film, Compass, Crosshair, Sliders, Calendar, MapPin, ShoppingBag } from "lucide-react";
import { PhotoMap } from "./PhotoMap";
import { getPhotoImageUrl } from "@/lib/imageUrl";

interface TechnicalDetailsProps {
  photo: Photo;
}

export function TechnicalDetails({ photo }: TechnicalDetailsProps) {
  const isAnalogFilm = photo.film && photo.film.toLowerCase() !== "digital";

  // Prefer full-resolution master dimensions when available; fall back to display size
  let width: number | undefined;
  let height: number | undefined;
  if (photo.fullSize && photo.fullSize.width > 0 && photo.fullSize.height > 0) {
    width = photo.fullSize.width;
    height = photo.fullSize.height;
  } else if (photo.size && typeof photo.size === "object") {
    width = photo.size.width;
    height = photo.size.height;
  } else if (typeof photo.size === "string") {
    const parts = (photo.size as string).toLowerCase().split("x");
    const w = parseInt(parts[0], 10);
    const h = parseInt(parts[1], 10);
    if (!isNaN(w) && !isNaN(h)) {
      width = w;
      height = h;
    }
  }

  // Calculate megapixels if dimensions are valid numbers
  const megapixels =
    width && height && !isNaN(width * height)
      ? ((width * height) / 1_000_000).toFixed(1)
      : null;

  return (
    <div className="bg-surface border border-surface-border rounded-sm p-6 space-y-6 text-sm">
      <div className="flex items-center justify-between border-b border-surface-border pb-4">
        <h3 className="font-semibold text-foreground tracking-wide flex items-center space-x-2">
          <Sliders className="w-4 h-4 text-accent" />
          <span>Technical & Exposure Details</span>
        </h3>
        <span className="text-xs text-muted font-mono">ID: {photo.photoID}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Gear & Optics */}
        <div className="space-y-2">
          <h4 className="text-xs uppercase tracking-wider text-muted font-semibold flex items-center space-x-1.5">
            <Camera className="w-3.5 h-3.5 text-muted" />
            <span>Camera & Lens</span>
          </h4>
          <div className="space-y-1 text-foreground">
            <div><span className="text-muted text-xs">Camera:</span> {photo.camera}</div>
            {photo.lens && <div><span className="text-muted text-xs">Lens:</span> {photo.lens}</div>}
            {photo.tripod && (
              <div><span className="text-muted text-xs">Tripod:</span> {photo.tripod}</div>
            )}
            <div>
              <span className="text-muted text-xs">Capture Medium:</span>{" "}
              <span className={isAnalogFilm ? "text-amber-600 dark:text-amber-300 font-medium" : ""}>
                {photo.film}
              </span>
            </div>
          </div>
        </div>

        {/* Exposure Settings */}
        <div className="space-y-2">
          <h4 className="text-xs uppercase tracking-wider text-muted font-semibold flex items-center space-x-1.5">
            <Crosshair className="w-3.5 h-3.5 text-muted" />
            <span>Exposure Pyramid</span>
          </h4>
          <div className="space-y-1 text-foreground">
            <div className="flex items-center space-x-4">
              {photo.focalLength && <span><span className="text-muted text-xs">Focal:</span> {photo.focalLength}</span>}
              {photo.aperture && <span><span className="text-muted text-xs">Aperture:</span> {photo.aperture}</span>}
            </div>
            <div className="flex items-center space-x-4">
              {photo.shutterspeed && <span><span className="text-muted text-xs">Shutter:</span> {photo.shutterspeed}s</span>}
              {photo.sensitivity && <span><span className="text-muted text-xs">ISO:</span> {photo.sensitivity.replace("ISO ", "")}</span>}
            </div>
            {photo.exposureCompensation && (
              <div><span className="text-muted text-xs">Exposure Comp:</span> {photo.exposureCompensation}</div>
            )}
            {photo.whiteBalance && (
              <div><span className="text-muted text-xs">White Balance:</span> {photo.whiteBalance}</div>
            )}
          </div>
        </div>

        {/* Capture Date & Dimensions */}
        <div className="space-y-2">
          <h4 className="text-xs uppercase tracking-wider text-muted font-semibold flex items-center space-x-1.5">
            <Calendar className="w-3.5 h-3.5 text-muted" />
            <span>Dimensions & Date</span>
          </h4>
          <div className="space-y-1 text-foreground">
            <div>
              <span className="text-muted text-xs">Date:</span>{" "}
              {photo.dateTaken.year}-{String(photo.dateTaken.month).padStart(2, "0")}-{String(photo.dateTaken.day).padStart(2, "0")}
            </div>
            {width && height && (
              <div>
                <span className="text-muted text-xs">Resolution:</span> {width} × {height}
                {megapixels && <span className="text-muted text-xs"> ({megapixels} MP)</span>}
              </div>
            )}
            {photo.availability && (
              <div className="pt-1 flex items-center space-x-1.5 text-accent text-xs">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{photo.availability}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Geospatial Location & Embedded Map */}
      {photo.location && (
        <div className="border-t border-surface-border pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center space-x-2 text-foreground">
              <MapPin className="w-4 h-4 text-accent" />
              <span>Coordinates:</span>
              <span className="font-mono text-muted">
                {photo.location.latitude.toFixed(5)}, {photo.location.longitude.toFixed(5)}
              </span>
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${photo.location.latitude},${photo.location.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:text-accent-light underline underline-offset-4"
            >
              Open in Google Maps ↗
            </a>
          </div>

          <PhotoMap
            latitude={photo.location.latitude}
            longitude={photo.location.longitude}
            title={photo.title}
            thumbnailUrl={getPhotoImageUrl(photo, 400)}
            height="260px"
          />
        </div>
      )}
    </div>
  );
}
