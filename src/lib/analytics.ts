export type AnalyticsValue = string | number | boolean;
export type AnalyticsPayload = Record<string, AnalyticsValue>;

interface UmamiApi {
  track?: (eventName: string, data?: AnalyticsPayload) => void;
}

export function sanitizeAnalyticsPayload(
  data?: Record<string, unknown>,
): AnalyticsPayload | undefined {
  if (!data) return undefined;
  const out: AnalyticsPayload = {};
  let hasAny = false;
  for (const [k, v] of Object.entries(data)) {
    if (typeof v === "string") {
      out[k] = v.slice(0, 80);
      hasAny = true;
    } else if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = v;
      hasAny = true;
    } else if (typeof v === "boolean") {
      out[k] = v;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

export function trackEvent(eventName: string, data?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const umami = (window as unknown as { umami?: UmamiApi }).umami;
  if (!umami || typeof umami.track !== "function") return;
  try {
    umami.track(eventName, sanitizeAnalyticsPayload(data));
  } catch {
    // Analytics must never break student workflows.
  }
}
