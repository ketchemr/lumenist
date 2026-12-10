import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getPhotoById, getAdjacentPhotos } from "@/lib/photos";
import { getPhotoImageUrl } from "@/lib/imageUrl";
import { getSettings } from "@/lib/settings";
import { getSiteUrl } from "@/lib/siteUrl";
import { TechnicalDetails } from "@/components/TechnicalDetails";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PhotoBreadcrumbs } from "@/components/PhotoBreadcrumbs";
import { BackButton } from "@/components/BackButton";
import { PhotoViewer } from "@/components/PhotoViewer";
import { AdminPhotoControls } from "@/components/AdminPhotoControls";
import { ShareButton } from "@/components/ShareButton";
import { ChevronLeft, ChevronRight, Tag, Folder } from "lucide-react";

export const dynamic = "force-dynamic";

interface PhotoPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams?: Promise<{
    from?: string;
  }>;
}

export async function generateMetadata({
  params,
}: PhotoPageProps): Promise<Metadata> {
  const { id } = await params;
  const photo = getPhotoById(id);
  const settings = getSettings();
  const siteTitle = settings.siteTitle || "Fine Art Photography";

  if (!photo) {
    return {
      title: "Photograph Not Found",
    };
  }

  const title = photo.title;
  const description =
    photo.description ||
    `${photo.title} — Fine art landscape and nature photography by ${settings.artistName || "Photographer"}.`;

  const ogImageUrl = `/api/thumbnail?id=${encodeURIComponent(photo.photoID)}&w=600&fmt=jpg`;

  return {
    title,
    description,
    keywords: photo.keywords,
    openGraph: {
      title: `${title} | ${siteTitle}`,
      description,
      url: `/photo/${photo.photoID}`,
      siteName: siteTitle,
      type: "article",
      images: [
        {
          url: ogImageUrl,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${siteTitle}`,
      description,
      images: [ogImageUrl],
    },
    alternates: {
      canonical: `/photo/${photo.photoID}`,
    },
  };
}

export default async function PhotoPage({
  params,
  searchParams,
}: PhotoPageProps) {
  const { id } = await params;
  const { from } = (await searchParams) || {};
  const photo = getPhotoById(id);

  if (!photo) {
    notFound();
  }

  const { prev, next } = getAdjacentPhotos(photo.photoID);
  const settings = getSettings();
  const copyrightNotice =
    settings.copyrightOverlay ||
    (settings.artistName ? `© ${settings.artistName}` : "© Photographer");

  const baseUrl = await getSiteUrl();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Photograph",
    name: photo.title,
    description: photo.description || photo.title,
    creator: {
      "@type": "Person",
      name: settings.artistName || "Photographer",
    },
    image: `${baseUrl}/api/thumbnail?id=${encodeURIComponent(photo.photoID)}&w=600&fmt=jpg`,
    url: `${baseUrl}/photo/${photo.photoID}`,
    copyrightNotice,
    ...(photo.keywords && photo.keywords.length > 0
      ? { keywords: photo.keywords.join(", ") }
      : {}),
    ...(photo.location
      ? {
          contentLocation: {
            "@type": "Place",
            geo: {
              "@type": "GeoCoordinates",
              latitude: photo.location.latitude,
              longitude: photo.location.longitude,
            },
          },
        }
      : {}),
  };

  return (
    <div className="w-full pt-4 sm:pt-5 pb-8 space-y-5 sm:space-y-6">
      {/* High-priority preloading of current photograph and adjacent photographs */}
      <link rel="preload" as="image" href={getPhotoImageUrl(photo, 1600)} fetchPriority="high" />
      {next && (
        <link rel="prefetch" as="image" href={getPhotoImageUrl(next, 1600)} />
      )}
      {prev && (
        <link rel="prefetch" as="image" href={getPhotoImageUrl(prev, 1600)} />
      )}

      {/* Schema.org Photograph Structured Data for Search Console & Google Images */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Top Navigation & Breadcrumb Trail */}
      <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between text-xs text-muted border-b border-surface-border pb-3">
        <div className="flex items-center space-x-3">
          <BackButton
            fallbackCategory={from || photo.categories[0]}
            fallback={
              from
                ? (from.toLowerCase() === "all" ? "/galleries/All" : `/galleries/${encodeURIComponent(from)}`)
                : photo.categories[0]
                ? `/galleries/${encodeURIComponent(photo.categories[0])}`
                : "/galleries"
            }
            label="Back to Gallery"
          />
          <span className="text-surface-border hidden sm:inline">|</span>
          <div className="hidden sm:block">
            <PhotoBreadcrumbs
              photoTitle={photo.title}
              defaultCategory={photo.categories[0]}
              fromParam={from}
            />
          </div>
        </div>

        <div className="flex items-center space-x-3 sm:space-x-4">
          <ShareButton
            path={`/photo/${photo.photoID}`}
            title={photo.title}
            text={photo.description || undefined}
            variant="ghost"
            tooltip="Copy link to this photograph"
          />

          <span className="text-surface-border">|</span>

          {prev ? (
            <Link
              href={`/photo/${prev.photoID}${from ? `?from=${encodeURIComponent(from)}` : ""}`}
              className="inline-flex items-center space-x-1 hover:text-accent transition-colors"
              title={`Previous: ${prev.title}`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Previous</span>
            </Link>
          ) : (
            <span className="opacity-30 cursor-not-allowed inline-flex items-center space-x-1">
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Previous</span>
            </span>
          )}

          <span className="text-surface-border">|</span>

          {next ? (
            <Link
              href={`/photo/${next.photoID}${from ? `?from=${encodeURIComponent(from)}` : ""}`}
              className="inline-flex items-center space-x-1 hover:text-accent transition-colors"
              title={`Next: ${next.title}`}
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          ) : (
            <span className="opacity-30 cursor-not-allowed inline-flex items-center space-x-1">
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-4 h-4" />
            </span>
          )}

          <AdminPhotoControls photoID={photo.photoID} title={photo.title} />
        </div>
        </div>
      </div>

      {/* Main Photographic Presentation with Fullscreen Controls */}
      <div className="w-full px-1.5 sm:px-3">
        <PhotoViewer
          photo={photo}
          prevPhoto={prev || null}
          nextPhoto={next || null}
          copyrightNotice={copyrightNotice}
          showWatermark={settings.showWatermarkOverlay ?? false}
          fromGallery={from}
        />
      </div>

      <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 space-y-10 pt-4">
        {/* Story & Narrative */}
        <div className="space-y-4 max-w-3xl mx-auto text-center sm:text-left">
          <h1 className="text-2xl sm:text-3xl font-light text-foreground tracking-tight">
            {photo.title}
          </h1>

          {photo.description && (
            <p className="text-muted leading-relaxed text-sm sm:text-base font-normal">
              {photo.description}
            </p>
          )}

          {/* Categories & Keywords (Alphabetically Sorted) */}
          <div className="pt-2 flex flex-wrap items-center gap-2 justify-center sm:justify-start">
            {[...photo.categories]
              .sort((a, b) =>
                a.localeCompare(b, undefined, { sensitivity: "base" })
              )
              .map((cat) => (
                <Link
                  key={cat}
                  href={`/galleries/${encodeURIComponent(cat)}`}
                  className="inline-flex items-center space-x-1 text-xs bg-surface hover:bg-surface-hover border border-surface-border px-2.5 py-1 rounded text-accent transition-colors"
                >
                  <Folder className="w-3 h-3" />
                  <span>{cat}</span>
                </Link>
              ))}

            {[...photo.keywords]
              .sort((a, b) =>
                a.localeCompare(b, undefined, { sensitivity: "base" })
              )
              .map((kw) => (
                <Link
                  key={kw}
                  href={`/explore?tag=${encodeURIComponent(kw)}`}
                  className="inline-flex items-center space-x-1 text-xs text-muted hover:text-accent bg-surface/50 hover:bg-surface border border-surface-border/50 hover:border-accent/40 px-2 py-0.5 rounded transition-all group"
                  title={`Explore other photographs tagged "${kw}"`}
                >
                  <Tag className="w-2.5 h-2.5 text-muted/70 group-hover:text-accent transition-colors" />
                  <span>{kw}</span>
                </Link>
              ))}
          </div>
        </div>

        {/* Deep Photographic Technical Details */}
        <div className="pt-6">
          <TechnicalDetails photo={photo} />
        </div>
      </div>
    </div>
  );
}
