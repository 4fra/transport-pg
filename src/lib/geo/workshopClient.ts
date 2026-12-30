import {
  bindGeoTutorialToggle,
  formatMMSS,
  pickExamSet,
  readDone,
  renderExamScoreHtml,
  saveDone,
  syncGeoUrl,
  trackGeo,
} from "./_workshopHelpers.js";
import {
  downloadPrintableSheet,
  renderConstructionListHtml,
  renderPlayerHtml,
} from "./_workshopRender.js";
import type { GeoConstruction } from "./types.js";

export async function initGeoWorkshop(): Promise<void> {
  const root = document.getElementById("geo-workshop");
  if (!root || root.dataset.init === "1") return;
  root.dataset.init = "1";

  const dashboardEl = document.getElementById("geo-dashboard")!;
  const sessionEl = document.getElementById("geo-session")!;
  const listEl = document.getElementById("geo-list")!;
  const playerEl = document.getElementById("geo-player")!;
  const stepBar = document.getElementById("geo-step-bar") as HTMLElement | null;
  const stepBadge = document.getElementById("geo-session-step-badge");
  const readinessLabel = document.getElementById("geo-readiness-label");
  const readinessBar = document.getElementById("geo-readiness-bar") as HTMLElement | null;
  const filterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-geo-filter]"));
  const examBar = document.getElementById("geo-exam-bar")!;
  const examTabs = document.getElementById("geo-exam-tabs")!;
  const examTimer = document.getElementById("geo-exam-timer")!;
  const examResult = document.getElementById("geo-exam-result")!;

  bindGeoTutorialToggle(
    document.getElementById("geo-tut-toggle") as HTMLButtonElement | null,
    document.getElementById("geo-tutorial-box"),
  );

  let all: GeoConstruction[] = [];
  let activeFilter = "all";
  let current: GeoConstruction | null = null;
  let stepIdx = 0;
  let blindMode = false;
  let mzPick: number | null = null;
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
    listEl.innerHTML = `<li class="muted">Nie udało się wczytać banku konstrukcji. Odśwież stronę.</li>`;
    return;
  }

  const stopTimer = (): void => {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const updateMastery = (): void => {
    const done = readDone();
    const count = all.filter((c) => done[c.id]).length;
    const pct = all.length > 0 ? Math.round((count / all.length) * 100) : 0;
    if (readinessLabel) readinessLabel.textContent = `${count} / ${all.length} (${pct}%)`;
    if (readinessBar) readinessBar.style.width = `${pct}%`;
  };

  const nextConstruction = (): GeoConstruction | null => {
    if (!current || all.length === 0) return null;
    const pool = examMode ? examSet : all;
    const idx = pool.findIndex((c) => c.id === current?.id);
    return idx >= 0 && idx + 1 < pool.length ? pool[idx + 1]! : null;
  };

  const openDashboard = (): void => {
    stopTimer();
    examMode = false;
    examRevealed = false;
    examBar.hidden = true;
    examResult.hidden = true;
    current = null;
    sessionEl.hidden = true;
    dashboardEl.hidden = false;
    syncGeoUrl(null);
    updateMastery();
    renderList();
  };

  const openConstruction = (found: GeoConstruction, initialStep = 0, keepExam = false): void => {
    if (!keepExam) {
      stopTimer();
      examMode = false;
      examBar.hidden = true;
      examResult.hidden = true;
    }
    current = found;
    stepIdx = Math.max(0, Math.min(found.steps.length - 1, initialStep));
    blindMode = false;
    mzPick = null;
    dashboardEl.hidden = true;
    sessionEl.hidden = false;
    if (!keepExam) syncGeoUrl(found.id, stepIdx);
    renderPlayer();
  };

  const renderList = (): void => {
    const rows = activeFilter === "all" ? all : all.filter((c) => c.family === activeFilter);
    listEl.innerHTML = renderConstructionListHtml(rows, readDone(), current?.id ?? null);
    listEl.querySelectorAll<HTMLButtonElement>("[data-open-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = all.find((c) => c.id === btn.dataset.openId);
        if (found) openConstruction(found, 0);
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
        const target = examSet[Number(b.dataset.examIdx || 0)];
        if (!target) return;
        openConstruction(target, 0, true);
        renderExamBar();
      });
    });
  };

  const renderPlayer = (): void => {
    if (!current) return;
    const c = current;
    const totalSteps = c.steps.length - 1;
    const pct = totalSteps > 0 ? Math.round((stepIdx / totalSteps) * 100) : 100;
    if (stepBar) stepBar.style.width = `${pct}%`;
    if (stepBadge) {
      stepBadge.textContent = stepIdx === 0 ? `Krok 0 / ${totalSteps} (dane)` : `Krok ${stepIdx} / ${totalSteps}`;
    }
    const nxt = nextConstruction();
    playerEl.innerHTML = renderPlayerHtml(c, {
      stepIdx,
      isDone: Boolean(readDone()[c.id]),
      blindMode,
      lockSteps: examMode && !examRevealed,
      hasNextConstruction: Boolean(nxt),
      mzPick,
    });
    const setStep = (s: number): void => {
      stepIdx = Math.max(0, Math.min(totalSteps, s));
      if (!examMode) syncGeoUrl(c.id, stepIdx);
      renderPlayer();
    };
    playerEl.querySelector("#geo-prev")?.addEventListener("click", () => setStep(stepIdx - 1));
    playerEl.querySelector("#geo-next")?.addEventListener("click", () => setStep(stepIdx + 1));
    playerEl.querySelector("#geo-start-step1")?.addEventListener("click", () => setStep(1));
    playerEl.querySelector("#geo-show-all")?.addEventListener("click", () => { blindMode = false; setStep(totalSteps); });
    playerEl.querySelector("#geo-blind")?.addEventListener("click", () => { blindMode = !blindMode; renderPlayer(); });
    playerEl.querySelector("#geo-mark-done")?.addEventListener("click", () => {
      const m = readDone();
      m[c.id] = !m[c.id];
      saveDone(m);
      if (m[c.id]) trackGeo("geo_step_complete", { id: c.id });
      updateMastery();
      renderPlayer();
    });
    playerEl.querySelector("#geo-next-constr")?.addEventListener("click", () => {
      if (nxt) {
        openConstruction(nxt, 0, examMode);
        if (examMode) renderExamBar();
      }
    });
    playerEl.querySelectorAll<HTMLButtonElement>("[data-mz-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mzPick = Number(btn.dataset.mzOpt || -1);
        renderPlayer();
      });
    });
  };

  document.getElementById("geo-back-list")?.addEventListener("click", openDashboard);
  document.getElementById("geo-dl-sheet")?.addEventListener("click", () => {
    if (!current) return;
    downloadPrintableSheet(current);
    trackGeo("geo_sheet_download", { id: current.id });
  });
  document.getElementById("geo-start-next")?.addEventListener("click", () => {
    const done = readDone();
    const firstTodo = all.find((c) => !done[c.id]) ?? all[0];
    if (firstTodo) openConstruction(firstTodo, 0);
  });
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.geoFilter || "all";
      filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderList();
    });
  });
  document.getElementById("geo-exam-btn")?.addEventListener("click", () => {
    stopTimer();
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
      if (secsLeft <= 0) stopTimer();
    }, 1000);
    trackGeo("geo_exam_start", { tasks: examSet.length });
    if (examSet[0]) openConstruction(examSet[0], 0, true);
    renderExamBar();
  });
  document.getElementById("geo-exam-finish")?.addEventListener("click", () => {
    stopTimer();
    examRevealed = true;
    examResult.hidden = false;
    const renderScore = (): void => {
      examResult.innerHTML = renderExamScoreHtml(examSet, examSelfChecked);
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
    if (!current || sessionEl.hidden || (examMode && !examRevealed)) return;
    const tag = (ev.target as HTMLElement | null)?.tagName ?? "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "ArrowRight") {
      stepIdx = Math.min(current.steps.length - 1, stepIdx + 1);
      if (!examMode) syncGeoUrl(current.id, stepIdx);
      renderPlayer();
    } else if (ev.key === "ArrowLeft") {
      stepIdx = Math.max(0, stepIdx - 1);
      if (!examMode) syncGeoUrl(current.id, stepIdx);
      renderPlayer();
    } else if (stepIdx === 0 && ["1", "2", "3"].includes(ev.key)) {
      const idx = Number(ev.key) - 1;
      if (idx < current.moveZero.options.length) {
        mzPick = idx;
        renderPlayer();
      }
    }
  });

  updateMastery();
  renderList();
  const params = new URLSearchParams(window.location.search);
  const k = params.get("k");
  if (k) {
    const found = all.find((c) => c.id === k);
    if (found) openConstruction(found, Number(params.get("step") || 0));
  }
}
