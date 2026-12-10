"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { Photo } from "@/types/photo";
import { WatermarkBadge } from "@/components/WatermarkBadge";
import { VideoPlayBadge } from "@/components/VideoPlayBadge";
import { isVideoPhoto } from "@/lib/media";
import { getPhotoImageUrl } from "@/lib/imageUrl";

interface JustifiedGalleryProps {
  photos: Photo[];
  targetRowHeight?: number;
  gap?: number;
  showWatermark?: boolean;
  copyrightNotice?: string;
  categoryName?: string;
}

interface CalculatedPhoto {
  photo: Photo;
  width: number;
  height: number;
}

interface CalculatedRow {
  photos: CalculatedPhoto[];
  height: number;
}

export function JustifiedGallery({
  photos,
  targetRowHeight = 210,
  gap = 8,
  showWatermark = false,
  copyrightNotice = "© Photographer",
  categoryName,
}: JustifiedGalleryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Default to 1200px for SSR so initial HTML pre-renders real justified images
  const [containerWidth, setContainerWidth] = useState<number>(1200);

  // Measure container width responsively with ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Set initial width
    const measured = el.getBoundingClientRect().width;
    if (measured > 0) {
      setContainerWidth(measured);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        if (width > 0) {
          setContainerWidth(width);
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Responsive target row height (smaller on mobile)
  const effectiveTargetHeight = useMemo(() => {
    if (containerWidth <= 0) return targetRowHeight;
    if (containerWidth < 640) return Math.round(targetRowHeight * 0.72); // ~150px on phone
    if (containerWidth < 1024) return Math.round(targetRowHeight * 0.88); // ~185px on tablet
    return targetRowHeight; // ~210px on desktop
  }, [containerWidth, targetRowHeight]);

  // Compute justified rows with min-height safety guard
  const rows = useMemo(() => {
    if (containerWidth <= 0 || photos.length === 0) return [];

    const calculatedRows: CalculatedRow[] = [];
    const minRowHeight = Math.round(effectiveTargetHeight * 0.72); // Never shrink below ~150px desktop
    let currentRow: { photo: Photo; ar: number }[] = [];
    let currentArSum = 0;

    const finalizeRow = (items: { photo: Photo; ar: number }[], arSum: number, forceHeight?: number) => {
      if (items.length === 0) return;
      const gapsWidth = (items.length - 1) * gap;
      const availableWidth = containerWidth - gapsWidth;
      const rowHeight = forceHeight || Math.round(availableWidth / arSum);
      let remainingWidth = availableWidth;

      const rowPhotos: CalculatedPhoto[] = items.map((item, idx) => {
        const isLastInRow = idx === items.length - 1;
        const itemWidth = isLastInRow
          ? remainingWidth
          : Math.round(rowHeight * item.ar);
        remainingWidth -= itemWidth;

        return {
          photo: item.photo,
          width: itemWidth,
          height: rowHeight,
        };
      });

      calculatedRows.push({ photos: rowPhotos, height: rowHeight });
    };

    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      // Default aspect ratio fallback: 1.5 (3:2), clamped to sane bounds
      const rawAr = photo.size?.aspectRatio || 1.5;
      const ar = Math.max(0.4, Math.min(4.0, rawAr));

      // Check what height would be if we add this photo to currentRow
      const testArSum = currentArSum + ar;
      const gapsWidth = currentRow.length * gap;
      const availableWidth = containerWidth - gapsWidth;
      const potentialHeight = availableWidth / testArSum;

      // If adding this photo causes the row height to collapse below minRowHeight,
      // close the current row FIRST so existing photos aren't squished!
      if (currentRow.length > 0 && potentialHeight < minRowHeight) {
        finalizeRow(currentRow, currentArSum);
        currentRow = [{ photo, ar }];
        currentArSum = ar;
        continue;
      }

      currentRow.push({ photo, ar });
      currentArSum += ar;

      // If potential height reached target height, finalize row flush to edges
      if (potentialHeight <= effectiveTargetHeight) {
        finalizeRow(currentRow, currentArSum, Math.round(potentialHeight));
        currentRow = [];
        currentArSum = 0;
      }
    }

    // Handle leftover photos in the last row (keep at target height without stretching)
    if (currentRow.length > 0) {
      const rowPhotos: CalculatedPhoto[] = currentRow.map((item) => ({
        photo: item.photo,
        width: Math.round(effectiveTargetHeight * item.ar),
        height: effectiveTargetHeight,
      }));
      calculatedRows.push({
        photos: rowPhotos,
        height: effectiveTargetHeight,
      });
    }

    return calculatedRows;
  }, [photos, containerWidth, effectiveTargetHeight, gap]);

  return (
    <div ref={containerRef} className="w-full">
      {/* Justified rows with flush left & right margins */}
      <div className="space-y-2" style={{ gap: `${gap}px` }}>
        {rows.map((row, rowIdx) => (
          <div
            key={rowIdx}
            className="flex items-center"
            style={{
              height: `${row.height}px`,
              gap: `${gap}px`,
              marginBottom: `${gap}px`,
            }}
          >
            {row.photos.map(({ photo, width, height }, photoIdx) => (
              <Link
                key={photo.photoID}
                href={`/photo/${photo.photoID}${
                  categoryName ? `?from=${encodeURIComponent(categoryName)}` : ""
                }`}
                style={{
                  width: `${width}px`,
                  height: `${height}px`,
                }}
                draggable={false}
                onClick={(e) => {
                  if (window.getSelection()?.toString()) {
                    e.preventDefault();
                  }
                }}
                className="relative block overflow-hidden group bg-surface dark:bg-black shrink-0 transition-transform duration-200 hover:z-10 select-none"
                title={`${photo.title} (${photo.dateTaken.year || ""})`}
                onContextMenu={(e) => e.preventDefault()}
              >
                {/* Full uncropped thumbnail served via Lanczos3 anti-aliasing thumbnailer in WebP with prioritized above-the-fold loading */}
                <img
                  src={getPhotoImageUrl(photo, 600, "webp")}
                  alt={photo.title}
                  loading={rowIdx < 2 ? "eager" : "lazy"}
                  fetchPriority={rowIdx === 0 && photoIdx < 4 ? "high" : "auto"}
                  decoding="async"
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02] select-none pointer-events-none"
                />

                {/* Video indicator */}
                {isVideoPhoto(photo) && <VideoPlayBadge size="sm" />}

                {/* Copyright watermark badge & protection shield */}
                <WatermarkBadge
                  show={showWatermark}
                  notice={copyrightNotice}
                  size="sm"
                  withShield={true}
                />

                {/* Subtle hover overlay with title */}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors pointer-events-none" />
                <div className="photo-overlay absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-20 pointer-events-auto select-text">
                  <p className="text-xs text-white truncate font-medium drop-shadow select-text cursor-text">
                    {photo.title}
                  </p>
                  <p className="text-[10px] text-gray-200 truncate select-text cursor-text">
                    <span className="font-mono select-text">{photo.photoID}</span>
                    {photo.categories && photo.categories.length > 0 && (
                      <span className="select-text"> · {photo.categories.slice(0, 2).join(" · ")}</span>
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
