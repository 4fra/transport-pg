import { EARTHWORKS_CONSTRUCTIONS } from "./data/earthworks.js";
import { MARKED_PROJECTIONS_A } from "./data/markedProjectionsA.js";
import { MARKED_PROJECTIONS_B } from "./data/markedProjectionsB.js";
import { MONGE_TRANSFORM_A } from "./data/mongeTransformA.js";
import { MONGE_TRANSFORM_B } from "./data/mongeTransformB.js";
import { SECTIONS_INTERSECTIONS_CONSTRUCTIONS } from "./data/sectionsIntersections.js";
import type { GeoConstruction, GeoFamily } from "./types.js";

export { GEO_VISUAL_CARDS } from "./visualCards.js";
export type { GeoConstruction, GeoFamily, GeoPrimitive, GeoStep, GeoVisualCard } from "./types.js";

export const GEO_FAMILIES: { id: GeoFamily; label: string }[] = [
  { id: "monge-transform", label: "Monge: Transformacje" },
  { id: "sections-intersections", label: "Przekroje i Przenikanie" },
  { id: "marked-projections", label: "Rzuty cechowane" },
  { id: "earthworks", label: "Roboty ziemne" },
];

export const GEO_CONSTRUCTIONS: GeoConstruction[] = [
  ...MONGE_TRANSFORM_A,
  ...MONGE_TRANSFORM_B,
  ...SECTIONS_INTERSECTIONS_CONSTRUCTIONS,
  ...MARKED_PROJECTIONS_A,
  ...MARKED_PROJECTIONS_B,
  ...EARTHWORKS_CONSTRUCTIONS,
];

export const GEO_CONSTRUCTION_IDS: string[] = GEO_CONSTRUCTIONS.map((c) => c.id);
