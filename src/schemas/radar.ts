import { z } from "zod";

export const radarBadgeSchema = z.enum([
  "EGZAMIN",
  "POPRAWKA",
  "KOLOKWIUM",
  "ZALICZENIE",
  "INFO",
]);

export type RadarBadge = z.infer<typeof radarBadgeSchema>;

export const radarEventSchema = z.object({
  uid: z.string().min(1),
  summary: z.string().min(1),
  startIso: z.string().min(1),
  endIso: z.string().optional(),
  allDay: z.boolean(),
  location: z.string(),
  description: z.string(),
  badge: radarBadgeSchema,
  subjectSlug: z.string().optional(),
});

export const radarSnapshotSchema = z.object({
  fetchedAt: z.string().min(1),
  source: z.string().min(1),
  calendarName: z.string(),
  events: z.array(radarEventSchema),
});

export type RadarEvent = z.infer<typeof radarEventSchema>;
export type RadarSnapshot = z.infer<typeof radarSnapshotSchema>;
