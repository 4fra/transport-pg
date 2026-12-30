import type { APIRoute } from "astro";
import { GEO_CONSTRUCTIONS, GEO_VISUAL_CARDS } from "../../../../lib/geo/index.js";

export const GET: APIRoute = () => {
  const body = JSON.stringify({
    constructions: GEO_CONSTRUCTIONS,
    visualCards: GEO_VISUAL_CARDS,
  });
  return new Response(body, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
