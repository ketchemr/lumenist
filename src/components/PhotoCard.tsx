import Link from "next/link";
import { Photo } from "@/types/photo";
import { WatermarkBadge } from "@/components/WatermarkBadge";
import { VideoPlayBadge } from "@/components/VideoPlayBadge";
import { isVideoPhoto } from "@/lib/media";
import { getPhotoImageUrl } from "@/lib/imageUrl";

interface PhotoCardProps {
  photo: Photo;
  heightClass?: string;
  showWatermark?: boolean;
  copyrightNotice?: string;
}

export function PhotoCard({
  photo,
  heightClass = "h-[160px] sm:h-[200px] md:h-[220px]",
  showWatermark = false,
  copyrightNotice = "© Photographer",
}: PhotoCardProps) {
  return (
    <Link
      href={`/photo/${photo.photoID}`}
      draggable={false}
      onClick={(e) => {
        if (window.getSelection()?.toString()) {
          e.preventDefault();
        }
      }}
      className={`relative inline-block ${heightClass} overflow-hidden group bg-surface dark:bg-black shrink-0 transition-transform duration-200 hover:z-10 rounded-[1px] select-none`}
      title={photo.title}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full, uncropped photograph thumbnail */}
      <img
        src={getPhotoImageUrl(photo, 600, "webp")}
        alt={photo.title}
        loading="lazy"
        draggable={false}
        onContextMenu={(e) => e.preventDefault()}
        className="h-full w-auto block object-contain transition-transform duration-300 group-hover:scale-[1.02] select-none pointer-events-none"
      />

      {/* Transparent protection shield */}
      <div
        className="absolute inset-0 z-10 select-none cursor-pointer"
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Video indicator */}
      {isVideoPhoto(photo) && <VideoPlayBadge size="sm" />}

      {/* Copyright watermark badge */}
      <WatermarkBadge
        show={showWatermark}
        notice={copyrightNotice}
        size="xs"
      />

      {/* Subtle hover overlay with title */}
      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors pointer-events-none" />
      <div className="photo-overlay absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-20 pointer-events-auto select-text">
        <p className="text-xs text-white truncate font-medium drop-shadow-md select-text cursor-text">
          {photo.title}
        </p>
        <p className="text-[10px] text-gray-300 truncate select-text cursor-text">
          <span className="font-mono select-text">{photo.photoID}</span>
          {photo.categories && photo.categories.length > 0 && (
            <span className="select-text"> · {photo.categories.slice(0, 2).join(" · ")}</span>
          )}
        </p>
      </div>
    </Link>
  );
}
