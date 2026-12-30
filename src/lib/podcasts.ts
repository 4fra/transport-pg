import type { Catalog } from "../schemas/content.js";

export interface PodcastItem {
  id: string;
  src: string;
  title: string;
  durationMin?: number;
  subjectSlug: string;
  subjectTitle: string;
  subjectHref: string;
  semesterSlug: string;
}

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
      items.push({
        id: makeTrackId(subj.audioPath),
        src: subj.audioPath,
        title: subj.audioTitle ?? `Powtórka: ${subj.title}`,
        durationMin: subj.audioDurationMin,
        subjectSlug: subj.slug,
        subjectTitle: subj.title,
        subjectHref,
        semesterSlug: semester.slug,
      });
    }
    for (const extra of subj.extraAudio ?? []) {
      items.push({
        id: makeTrackId(extra.path),
        src: extra.path,
        title: extra.title,
        durationMin: extra.durationMin,
        subjectSlug: subj.slug,
        subjectTitle: subj.title,
        subjectHref,
        semesterSlug: semester.slug,
      });
    }
  }
  return items.sort((a, b) => {
    const aPri = a.subjectSlug === "podstawy-logistyki" ? 0 : 1;
    const bPri = b.subjectSlug === "podstawy-logistyki" ? 0 : 1;
    return aPri - bPri;
  });
}

export function totalPodcastMinutes(items: PodcastItem[]): number {
  return items.reduce((sum, item) => sum + (item.durationMin ?? 0), 0);
}
