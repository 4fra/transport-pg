const ALLOWED_RATES = new Set([1, 1.25, 1.5, 2]);

export function clampSeekTime(current: number, delta: number, duration: number): number {
  const base = Number.isFinite(current) ? current : 0;
  const target = Math.max(0, base + delta);
  if (!Number.isFinite(duration) || duration <= 0) return target;
  return Math.min(target, duration);
}

export function isTrackDone(time: number, duration: number): boolean {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0) return false;
  return time / duration >= 0.9;
}

export function formatTimeMMSS(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function parseSavedRate(raw: string | null): number {
  const num = Number(raw);
  return ALLOWED_RATES.has(num) ? num : 1;
}
