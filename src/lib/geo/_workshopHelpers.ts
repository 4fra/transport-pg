import { GEO_DONE_KEY, GEO_TUT_CLOSED_KEY } from "../_storageKeys.js";
import type { GeoConstruction, GeoFamily } from "./types.js";

export function readDone(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(GEO_DONE_KEY) || "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export function saveDone(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(GEO_DONE_KEY, JSON.stringify(map));
  } catch {
    // Storage may be blocked.
  }
}

export function trackGeo(event: string, data: Record<string, string | number>): void {
  const win = window as Window & {
    umami?: { track?: (n: string, d?: Record<string, string | number>) => void };
  };
  win.umami?.track?.(event, data);
}

export function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function pickExamSet(list: GeoConstruction[]): GeoConstruction[] {
  const families: GeoFamily[] = [
    "monge-transform",
    "sections-intersections",
    "marked-projections",
    "earthworks",
  ];
  return families
    .map((fam) => list.filter((c) => c.family === fam))
    .filter((pool) => pool.length > 0)
    .map((pool) => pool[Math.floor(Math.random() * pool.length)]!);
}

export function syncGeoUrl(id: string | null, step = 0): void {
  try {
    const url = new URL(window.location.href);
    if (id) {
      url.searchParams.set("k", id);
      if (step > 0) url.searchParams.set("step", String(step));
      else url.searchParams.delete("step");
    } else {
      url.searchParams.delete("k");
      url.searchParams.delete("step");
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  } catch {
    // Ignore history API errors.
  }
}

export function bindGeoTutorialToggle(
  toggle: HTMLButtonElement | null,
  box: HTMLElement | null,
): void {
  if (!toggle || !box) return;
  const savedOpen = (() => {
    try {
      return localStorage.getItem(GEO_TUT_CLOSED_KEY) === "0";
    } catch {
      return false;
    }
  })();
  box.hidden = !savedOpen;
  toggle.setAttribute("aria-expanded", String(savedOpen));
  toggle.addEventListener("click", () => {
    const nextOpen = box.hidden;
    box.hidden = !nextOpen;
    toggle.setAttribute("aria-expanded", String(nextOpen));
    try {
      localStorage.setItem(GEO_TUT_CLOSED_KEY, nextOpen ? "0" : "1");
    } catch {
      // Ignore storage errors.
    }
  });
}

export function renderExamScoreHtml(
  examSet: GeoConstruction[],
  checked: Set<string>,
): string {
  const pts = checked.size;
  const pct = Math.round((pts / examSet.length) * 100);
  const verdict = pct >= 60 ? "zaliczone" : "poniżej progu 60%";
  const boxes = examSet
    .map(
      (c, i) =>
        `<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-exam-ok="${c.id}" ${checked.has(c.id) ? "checked" : ""} /><span>Zad. ${i + 1} OK</span></label>`,
    )
    .join("");
  return `<strong>Sprawdź rysunki z krokami (${pts}/${examSet.length}, ${pct}%, ${verdict}):</strong><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">${boxes}</div>`;
}
