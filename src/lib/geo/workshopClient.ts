import { GEO_DONE_KEY } from "../_storageKeys.js";
import {
  downloadPrintableSheet,
  renderConstructionListHtml,
  renderPlayerHtml,
} from "./_workshopRender.js";
import type { GeoConstruction, GeoFamily } from "./types.js";

function readDone(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(GEO_DONE_KEY) || "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

function saveDone(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(GEO_DONE_KEY, JSON.stringify(map));
  } catch {
    // Storage may be blocked.
  }
}

function track(event: string, data: Record<string, string | number>): void {
  const win = window as Window & { umami?: { track?: (n: string, d?: Record<string, string | number>) => void } };
  win.umami?.track?.(event, data);
}

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function pickExamSet(list: GeoConstruction[]): GeoConstruction[] {
  const families: GeoFamily[] = ["monge-transform", "sections-intersections", "marked-projections", "earthworks"];
  return families
    .map((fam) => list.filter((c) => c.family === fam))
    .filter((pool) => pool.length > 0)
    .map((pool) => pool[Math.floor(Math.random() * pool.length)]!);
}

export async function initGeoWorkshop(): Promise<void> {
  const root = document.getElementById("geo-workshop");
  if (!root || root.dataset.init === "1") return;
  root.dataset.init = "1";

  const listEl = document.getElementById("geo-list")!;
  const playerEl = document.getElementById("geo-player")!;
  const masteryBadge = document.getElementById("geo-mastery-badge");
  const filterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-geo-filter]"));
  const examBtn = document.getElementById("geo-exam-btn") as HTMLButtonElement | null;
  const examBar = document.getElementById("geo-exam-bar")!;
  const examTabs = document.getElementById("geo-exam-tabs")!;
  const examTimer = document.getElementById("geo-exam-timer")!;
  const examFinishBtn = document.getElementById("geo-exam-finish") as HTMLButtonElement | null;
  const examResult = document.getElementById("geo-exam-result")!;

  let all: GeoConstruction[] = [];
  let activeFilter = "all";
  let current: GeoConstruction | null = null;
  let stepIdx = 0;
  let blindMode = false;
  let examMode = false;
  let examSet: GeoConstruction[] = [];
  let examRevealed = false;
  let examSelfChecked = new Set<string>();
  let timerId: number | null = null;
  let secsLeft = 45 * 60;

  try {
    const res = await fetch("/data/geo/s1/constructions.json");
    if (!res.ok) throw new Error("fetch failed");
    const data = (await res.json()) as { constructions?: GeoConstruction[] };
    all = data.constructions ?? [];
  } catch {
    listEl.innerHTML = `<p class="muted">Nie udało się wczytać banku konstrukcji. Odśwież stronę.</p>`;
    return;
  }

  const updateMastery = (): void => {
    const done = readDone();
    const count = all.filter((c) => done[c.id]).length;
    if (masteryBadge) {
      masteryBadge.textContent = `${count} / ${all.length} konstr.`;
      if (count >= Math.ceil(all.length * 0.6)) {
        masteryBadge.style.borderColor = "var(--ok)";
        masteryBadge.style.color = "var(--ok)";
      }
    }
  };

  const renderList = (): void => {
    const rows = activeFilter === "all" ? all : all.filter((c) => c.family === activeFilter);
    listEl.innerHTML = renderConstructionListHtml(rows, readDone(), current?.id ?? null);
    listEl.querySelectorAll<HTMLButtonElement>("[data-open-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = all.find((c) => c.id === btn.dataset.openId);
        if (!found) return;
        examMode = false;
        examBar.hidden = true;
        examResult.hidden = true;
        current = found;
        stepIdx = 0;
        blindMode = false;
        renderList();
        renderPlayer();
        playerEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    });
  };

  const renderExamBar = (): void => {
    examBar.hidden = !examMode;
    if (!examMode) return;
    examTabs.innerHTML = examSet
      .map((c, i) => `<button class="btn small${current?.id === c.id ? " active" : ""}" type="button" data-exam-idx="${i}">Zad. ${i + 1}</button>`)
      .join("");
    examTabs.querySelectorAll<HTMLButtonElement>("[data-exam-idx]").forEach((b) => {
      b.addEventListener("click", () => {
        current = examSet[Number(b.dataset.examIdx || 0)] ?? null;
        stepIdx = 0;
        renderExamBar();
        renderPlayer();
      });
    });
  };

  const renderPlayer = (): void => {
    if (!current) {
      playerEl.hidden = true;
      return;
    }
    const c = current;
    const totalSteps = c.steps.length - 1;
    playerEl.hidden = false;
    playerEl.innerHTML = renderPlayerHtml(c, stepIdx, Boolean(readDone()[c.id]), blindMode, examMode && !examRevealed, examMode);
    playerEl.querySelector("#geo-dl-sheet")?.addEventListener("click", () => {
      downloadPrintableSheet(c);
      track("geo_sheet_download", { id: c.id });
    });
    playerEl.querySelector("#geo-prev")?.addEventListener("click", () => { stepIdx = Math.max(0, stepIdx - 1); renderPlayer(); });
    playerEl.querySelector("#geo-next")?.addEventListener("click", () => { stepIdx = Math.min(totalSteps, stepIdx + 1); renderPlayer(); });
    playerEl.querySelector("#geo-show-all")?.addEventListener("click", () => { stepIdx = totalSteps; blindMode = false; renderPlayer(); });
    playerEl.querySelector("#geo-blind")?.addEventListener("click", () => { blindMode = !blindMode; renderPlayer(); });
    playerEl.querySelector("#geo-mark-done")?.addEventListener("click", () => {
      const m = readDone();
      m[c.id] = !m[c.id];
      saveDone(m);
      if (m[c.id]) track("geo_step_complete", { id: c.id });
      updateMastery();
      renderList();
      renderPlayer();
    });
    const mzFb = playerEl.querySelector<HTMLElement>("#geo-mz-fb");
    playerEl.querySelectorAll<HTMLButtonElement>("[data-mz-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ok = Number(btn.dataset.mzOpt || -1) === c.moveZero.correctIndex;
        if (mzFb) {
          mzFb.style.color = ok ? "var(--ok)" : "var(--danger)";
          mzFb.textContent = `${ok ? "Dobrze! " : "Pudło. "}${c.moveZero.why}`;
        }
      });
    });
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.geoFilter || "all";
      filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderList();
    });
  });

  examBtn?.addEventListener("click", () => {
    if (timerId) window.clearInterval(timerId);
    examMode = true;
    examRevealed = false;
    examSelfChecked = new Set();
    examSet = pickExamSet(all);
    secsLeft = 45 * 60;
    examTimer.textContent = formatMMSS(secsLeft);
    examResult.hidden = true;
    timerId = window.setInterval(() => {
      secsLeft -= 1;
      examTimer.textContent = formatMMSS(secsLeft);
      if (secsLeft <= 0 && timerId) window.clearInterval(timerId);
    }, 1000);
    current = examSet[0] ?? null;
    stepIdx = 0;
    track("geo_exam_start", { tasks: examSet.length });
    renderExamBar();
    renderPlayer();
  });

  examFinishBtn?.addEventListener("click", () => {
    if (timerId) window.clearInterval(timerId);
    examRevealed = true;
    examResult.hidden = false;
    const renderScore = (): void => {
      const pts = examSelfChecked.size;
      const pct = Math.round((pts / examSet.length) * 100);
      examResult.innerHTML = `<strong>Sprawdź rysunki z krokami (${pts}/${examSet.length}, ${pct}%${pct >= 60 ? ", zaliczone" : ", poniżej progu 60%"}):</strong>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
          ${examSet.map((c, i) => `<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-exam-ok="${c.id}" ${examSelfChecked.has(c.id) ? "checked" : ""} /><span>Zad. ${i + 1} OK</span></label>`).join("")}
        </div>`;
      examResult.querySelectorAll<HTMLInputElement>("[data-exam-ok]").forEach((cb) => {
        cb.addEventListener("change", () => {
          if (cb.checked) examSelfChecked.add(cb.dataset.examOk || "");
          else examSelfChecked.delete(cb.dataset.examOk || "");
          renderScore();
        });
      });
    };
    renderScore();
    renderPlayer();
  });

  window.addEventListener("keydown", (ev) => {
    if (!current || (examMode && !examRevealed)) return;
    const tag = (ev.target as HTMLElement | null)?.tagName ?? "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "ArrowRight") { stepIdx = Math.min(current.steps.length - 1, stepIdx + 1); renderPlayer(); }
    else if (ev.key === "ArrowLeft") { stepIdx = Math.max(0, stepIdx - 1); renderPlayer(); }
  });

  updateMastery();
  renderList();
  current = all[0] ?? null;
  renderPlayer();
}
