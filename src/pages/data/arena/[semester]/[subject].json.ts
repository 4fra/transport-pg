import type { APIRoute } from "astro";
import { loadArenaData } from "../../../../lib/_arenaData.js";
import { renderArenaProblems } from "../../../../lib/_renderPayloads.js";
import { isArenaSubjectSlug } from "../../../../lib/_storageKeys.js";
import { loadCatalog } from "../../../../lib/catalog.js";
import type { Catalog } from "../../../../schemas/content.js";

export function getStaticPaths() {
  const catalog = loadCatalog();
  const paths = [];
  for (const sem of catalog.semesters) {
    for (const subj of sem.subjects) {
      if (isArenaSubjectSlug(subj.slug)) {
        paths.push({
          params: { semester: sem.slug, subject: subj.slug },
          props: { semesterSlug: sem.slug, subject: subj },
        });
      }
    }
  }
  return paths;
}

export const GET: APIRoute = ({ props }) => {
  const { semesterSlug, subject } = props as {
    semesterSlug: string;
    subject: Catalog["semesters"][number]["subjects"][number];
  };
  const { arenaProblems } = loadArenaData(semesterSlug, subject);
  const body = JSON.stringify(renderArenaProblems(arenaProblems));
  return new Response(body, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
