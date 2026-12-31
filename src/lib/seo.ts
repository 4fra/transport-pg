import type { ShortItem } from "../schemas/content.js";
import type { PodcastItem } from "./podcasts.js";

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function formatIsoDuration(totalSeconds: number): string {
  const safe = Math.max(1, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  let out = "PT";
  if (hours > 0) out += `${hours}H`;
  if (mins > 0) out += `${mins}M`;
  if (secs > 0 || (hours === 0 && mins === 0)) out += `${secs}S`;
  return out;
}

export function buildShortVideoJsonLd(base: string, item: ShortItem): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: `${item.title} (${item.subjectTitle})`,
    description: item.summary,
    thumbnailUrl: [`${base}${item.posterPath}`],
    contentUrl: `${base}${item.videoPath}`,
    uploadDate: `${item.publishedAt}T08:00:00+01:00`,
    duration: formatIsoDuration(item.durationSec),
    inLanguage: "pl",
    isFamilyFriendly: true,
    url: `${base}/shorts/${item.id}`,
    publisher: {
      "@type": "Organization",
      name: "Transport PG",
      url: `${base}/`,
    },
  };
}

export function buildPodcastSeriesJsonLd(
  base: string,
  podcasts: PodcastItem[],
  totalMin: number,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "PodcastSeries",
    name: "Podcasty Transport PG",
    description: `${podcasts.length} odcinków audio (~${totalMin} min) do powtórki materiału na 1. semestrze Transportu PG.`,
    url: `${base}/podcasty`,
    inLanguage: "pl",
    hasPart: podcasts.map((p) => ({
      "@type": "PodcastEpisode",
      name: p.title,
      url: `${base}/podcasty#${p.id}`,
      datePublished: p.publishedAt ?? "2026-12-30",
      ...(p.durationMin ? { timeRequired: formatIsoDuration(p.durationMin * 60) } : {}),
      associatedMedia: {
        "@type": "AudioObject",
        contentUrl: `${base}${p.src}`,
        encodingFormat: "audio/ogg",
        ...(p.durationMin ? { duration: formatIsoDuration(p.durationMin * 60) } : {}),
      },
    })),
  };
}

export function buildLearningResourceJsonLd(opts: {
  base: string;
  url: string;
  title: string;
  description: string;
  subjectTitle: string;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: opts.title,
    description: opts.description,
    url: opts.url,
    inLanguage: "pl",
    educationalLevel: "undergraduate",
    learningResourceType: "study guide",
    about: opts.subjectTitle,
    provider: {
      "@type": "Organization",
      name: "Transport PG",
      url: `${opts.base}/`,
    },
  };
}
