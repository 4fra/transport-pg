import { DEVICE_ID_KEY } from "./_storageKeys.js";
import type { ShortCrowdStat } from "./shortsFeedEngine.js";

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, val: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore */ }
}

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.length < 8) {
      id = `tpg_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "tpg_anon_fallback";
  }
}

export function defaultStat(): ShortCrowdStat {
  return {
    likes: 0,
    confused: 0,
    comments: 0,
    views: 0,
    completions: 0,
    fastSkips: 0,
    rewatches: 0,
    myLike: false,
    myConfused: false,
  };
}

export function sendShortSignal(shortId: string, event: "view" | "complete" | "fast_skip" | "rewatch"): void {
  fetch(`/api/shorts/${encodeURIComponent(shortId)}/signal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
  }).catch(() => {});
}
