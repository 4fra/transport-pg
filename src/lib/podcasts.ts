import type { Catalog } from "../schemas/content.js";

export interface PodcastItem {
  id: string;
  src: string;
  title: string;
  durationMin?: number;
  publishedAt?: string;
  isNew?: boolean;
  subjectSlug: string;
  subjectTitle: string;
  subjectHref: string;
  semesterSlug: string;
}

const NEWEST_THRESHOLD = "2026-12-31";

function makeTrackId(src: string): string {
  const file = src.split("/").pop() ?? src;
  return file
    .replace(/\.opus$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function listSemesterPodcasts(semester: Catalog["semesters"][number]): PodcastItem[] {
  const items: PodcastItem[] = [];
  for (const subj of semester.subjects) {
    const subjectHref = `/${semester.slug}/${subj.slug}`;
    if (subj.audioPath) {
      const pub = subj.audioPublishedAt ?? "2026-12-30";
      items.push({
        id: makeTrackId(subj.audioPath),
        src: subj.audioPath,
        title: subj.audioTitle ?? `Powtórka: ${subj.title}`,
        durationMin: subj.audioDurationMin,
        publishedAt: pub,
        isNew: pub >= NEWEST_THRESHOLD,
        subjectSlug: subj.slug,
        subjectTitle: subj.title,
        subjectHref,
        semesterSlug: semester.slug,
      });
    }
    for (const extra of subj.extraAudio ?? []) {
      const pub = extra.publishedAt ?? "2026-12-30";
      items.push({
        id: makeTrackId(extra.path),
        src: extra.path,
        title: extra.title,
        durationMin: extra.durationMin,
        publishedAt: pub,
        isNew: pub >= NEWEST_THRESHOLD,
        subjectSlug: subj.slug,
        subjectTitle: subj.title,
        subjectHref,
        semesterSlug: semester.slug,
      });
    }
  }
  return items.sort((a, b) => {
    const dateCmp = (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "");
    if (dateCmp !== 0) return dateCmp;
    const aPri = a.subjectSlug === "podstawy-logistyki" ? 0 : 1;
    const bPri = b.subjectSlug === "podstawy-logistyki" ? 0 : 1;
    if (aPri !== bPri) return aPri - bPri;
    return a.id.localeCompare(b.id);
  });
}

export function totalPodcastMinutes(items: PodcastItem[]): number {
  return items.reduce((sum, item) => sum + (item.durationMin ?? 0), 0);
}
