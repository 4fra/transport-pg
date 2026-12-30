import type { APIRoute } from "astro";
import { loadDrillQuestions, renderDrillQuestions } from "../../../../lib/_renderPayloads.js";
import { loadCatalog } from "../../../../lib/catalog.js";
import type { Catalog } from "../../../../schemas/content.js";

export function getStaticPaths() {
  const catalog = loadCatalog();
  const paths = [];
  for (const sem of catalog.semesters) {
    for (const subj of sem.subjects) {
      const qs = loadDrillQuestions(sem.slug, subj);
      if (qs.length > 0) {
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
  const body = JSON.stringify(renderDrillQuestions(loadDrillQuestions(semesterSlug, subject)));
  return new Response(body, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
