import { computeArenaStats, pickDailySet, type ArenaProblemRef } from "./arenaEngine.js";
import { createArenaTone, DIFF_CLASS, DIFF_LABEL, readArenaState, saveArenaState, todayWarsaw, type ClientProblem } from "./_arenaHelpers.js";
import { loadCachedJson } from "./_jsonLoader.js";
import { renderArenaProblem } from "./_arenaSession.js";
import { mountArenaExam } from "./_arenaExam.js";
import { trackEvent } from "./analytics.js";

type ProblemRefWithTitle = ArenaProblemRef & { moduleTitle: string };

export function mountProblemArena(root: HTMLElement): void {
  const problemRefs = JSON.parse(root.dataset.problemRefs || "[]") as ProblemRefWithTitle[];
  const problemsUrl = root.dataset.problemsUrl || "";
  const defaultMuted = JSON.parse(root.dataset.defaultMuted || "[]") as string[];
  const storageKey = `tpg:arena:${root.dataset.subjectKey || "s1/default"}`;
  const readState = () => readArenaState(storageKey, defaultMuted);
  const today = todayWarsaw();
  const audio = createArenaTone();

  const byId = (id: string) => document.getElementById(id);
  const soundBtn = byId("arena-sound-btn");
  const dash = byId("arena-dashboard");
  const mods = byId("arena-modules");
  const picker = byId("arena-picker");
  const sess = byId("arena-session");
  const examEl = byId("arena-exam");
  const dailyListEl = byId("arena-daily-list");
  const retryBtn = byId("arena-retry-failed") as HTMLButtonElement | null;
  const scopeSum = byId("arena-scope-summary");
  const scopeChips = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-scope-mod]"));
  const countBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-gen-count]"));
  const allModSlugs = scopeChips.map((c) => c.dataset.scopeMod || "").filter(Boolean);

  if (soundBtn) {
    soundBtn.textContent = audio.isOn() ? "Dźwięk: WŁ" : "Dźwięk: WYŁ";
    soundBtn.addEventListener("click", () => {
      soundBtn.textContent = audio.toggle() ? "Dźwięk: WŁ" : "Dźwięk: WYŁ";
    });
  }

  let loadedProblems: ClientProblem[] | null = null;
  let queue: ClientProblem[] = [];
  let idx = 0;
  let genCount: 3 | 5 = 3;
  let salt = 0;
  let returnToPickerSlug: string | null = null;

  const statusTag = (st: string | undefined) =>
    st === "mastered" ? "✓ OPANOWANE" : st === "learning" ? "◐ Z PODPOWIEDZIĄ" : st === "failed" ? "✗ DO POPRAWY" : "NOWE";

  async function ensureProblems(): Promise<ClientProblem[] | null> {
    if (loadedProblems) return loadedProblems;
    if (!problemsUrl) return [];
    try {
      loadedProblems = await loadCachedJson<ClientProblem[]>(problemsUrl);
      return loadedProblems;
    } catch {
      return null;
    }
  }

  function showLoadError(container: HTMLElement | null, retryFn: () => void): void {
    if (!container) return;
    container.innerHTML = `<div style="padding:10px;border:1px solid var(--danger);color:var(--danger);">Nie udało się pobrać zadań. Sprawdź połączenie i spróbuj ponownie. <button class="btn small" type="button" data-retry-load style="margin-left:8px;">Spróbuj ponownie</button></div>`;
    container.querySelector("[data-retry-load]")?.addEventListener("click", retryFn);
  }

  function renderDashboard(): void {
    const state = readState();
    const st = computeArenaStats(problemRefs, state, today);
    const setText = (id: string, txt: string) => { const el = byId(id); if (el) el.textContent = txt; };
    setText("arena-mastered", `${st.mastered} / ${st.total}`);
    setText("arena-active7", `${st.active7} / 7 dni`);
    setText("arena-today", `${st.todayCount} zad.`);
    const mBar = byId("arena-mastered-bar");
    if (mBar) mBar.style.width = `${st.percent}%`;
    if (retryBtn) {
      retryBtn.hidden = st.failedCount === 0;
      retryBtn.textContent = `Tylko błędne (${st.failedCount})`;
    }
    for (const li of root.querySelectorAll<HTMLElement>("[data-amod-slug]")) {
      const stat = st.byModule[li.dataset.amodSlug || ""];
      const badge = li.querySelector<HTMLElement>("[data-amod-stat]");
      const bar = li.querySelector<HTMLElement>("[data-amod-bar]");
      if (badge && stat) badge.textContent = `${stat.mastered} / ${stat.total}`;
      if (bar && stat && stat.total > 0) bar.style.width = `${Math.round((stat.mastered / stat.total) * 100)}%`;
    }
    if (!dailyListEl) return;
    const muted = new Set(state.mutedModules ?? []);
    const activeCount = allModSlugs.filter((s) => !muted.has(s)).length;
    if (scopeSum) scopeSum.textContent = `${activeCount}/${allModSlugs.length}`;
    for (const chip of scopeChips) chip.classList.toggle("active", !muted.has(chip.dataset.scopeMod || ""));
    for (const cb of countBtns) cb.classList.toggle("active", Number(cb.dataset.genCount) === genCount);

    const dailyRefs = pickDailySet(problemRefs, state, today, { count: genCount, salt });
    dailyListEl.innerHTML = dailyRefs
      .map((p, i) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--line);background:var(--bg);"><div style="min-width:0;flex:1;"><span class="badge ${DIFF_CLASS[p.difficulty]} mono">${i + 1}. ${DIFF_LABEL[p.difficulty]}</span> <strong style="margin-left:6px;">${p.moduleTitle}</strong></div><div style="display:flex;gap:8px;align-items:center;"><span class="row-meta mono">${statusTag(state.records[p.pid]?.status)}</span><button class="btn small" type="button" data-daily-idx="${i}">Otwórz</button></div></div>`)
      .join("");
    dailyListEl.querySelectorAll<HTMLButtonElement>("[data-daily-idx]").forEach((btn) => {
      btn.addEventListener("click", () => void startByPids(dailyRefs.map((r) => r.pid), Number(btn.dataset.dailyIdx), null));
    });
  }

  function showHome(): void {
    if (sess) sess.hidden = true;
    if (picker) picker.hidden = true;
    if (dash) dash.hidden = false;
    if (mods) mods.hidden = false;
    returnToPickerSlug = null;
    renderDashboard();
  }

  function openModulePicker(slug: string): void {
    const pool = problemRefs.filter((p) => p.moduleSlug === slug).sort((a, b) => a.difficulty - b.difficulty);
    const listEl = byId("ap-list");
    const titleEl = byId("ap-title");
    if (!pool.length || !listEl || !picker) return;
    const state = readState();
    if (titleEl) titleEl.textContent = `${pool[0]!.moduleTitle} (${pool.length} zadań)`;
    listEl.innerHTML = pool
      .map((p, i) => `<button class="btn" type="button" data-pick-idx="${i}" style="justify-content:space-between;width:100%;min-height:44px;gap:8px;"><span><span class="badge ${DIFF_CLASS[p.difficulty]} mono">${DIFF_LABEL[p.difficulty]}</span> <span style="margin-left:6px;">Zadanie ${i + 1}</span></span><span class="row-meta mono">${statusTag(state.records[p.pid]?.status)}</span></button>`)
      .join("");
    listEl.querySelectorAll<HTMLButtonElement>("[data-pick-idx]").forEach((btn) => {
      btn.addEventListener("click", () => void startByPids(pool.map((r) => r.pid), Number(btn.dataset.pickIdx), slug));
    });
    if (dash) dash.hidden = true;
    if (mods) mods.hidden = true;
    if (sess) sess.hidden = true;
    picker.hidden = false;
  }

  function showNext(): void {
    if (idx >= queue.length) {
      audio.play(523, 0.14);
      window.setTimeout(() => audio.play(659, 0.16), 110);
      if (returnToPickerSlug) openModulePicker(returnToPickerSlug);
      else showHome();
      return;
    }
    renderArenaProblem({
      p: queue[idx]!,
      idx,
      total: queue.length,
      storageKey,
      today,
      playTone: audio.play,
      onNext: () => { idx += 1; showNext(); },
    });
  }

  async function startByPids(pids: string[], startAt: number, backSlug: string | null): Promise<void> {
    if (!pids.length) return;
    if (dash) dash.hidden = true;
    if (mods) mods.hidden = true;
    if (picker) picker.hidden = true;
    if (sess) sess.hidden = false;
    const body = byId("as-body");
    if (body && !loadedProblems) body.innerHTML = `<p class="muted mono">Ładowanie zadań...</p>`;
    const all = await ensureProblems();
    if (!all) {
      showLoadError(body, () => void startByPids(pids, startAt, backSlug));
      return;
    }
    const byPid = new Map(all.map((p) => [p.pid, p]));
    queue = pids.map((id) => byPid.get(id)).filter((p): p is ClientProblem => Boolean(p));
    if (!queue.length) { showHome(); return; }
    returnToPickerSlug = backSlug;
    idx = Math.min(startAt, queue.length - 1);
    showNext();
  }

  byId("as-quit")?.addEventListener("click", () => {
    if (returnToPickerSlug) openModulePicker(returnToPickerSlug);
    else showHome();
  });
  byId("ap-close")?.addEventListener("click", showHome);
  byId("arena-start-daily")?.addEventListener("click", () => {
    const daily = pickDailySet(problemRefs, readState(), today, { count: genCount, salt });
    trackEvent("arena_start_daily", { subject: root.dataset.subjectKey || "", count: daily.length });
    void startByPids(daily.map((p) => p.pid), 0, null);
  });
  byId("arena-reroll")?.addEventListener("click", () => { salt += 1; renderDashboard(); });
  for (const cb of countBtns) {
    cb.addEventListener("click", () => { genCount = Number(cb.dataset.genCount) === 5 ? 5 : 3; renderDashboard(); });
  }
  for (const chip of scopeChips) {
    chip.addEventListener("click", () => {
      const slug = chip.dataset.scopeMod || "";
      const state = readState();
      const next = new Set(state.mutedModules ?? []);
      if (next.has(slug)) next.delete(slug);
      else if (allModSlugs.length - next.size > 1) next.add(slug);
      saveArenaState(storageKey, { ...state, mutedModules: [...next] });
      renderDashboard();
    });
  }
  byId("arena-scope-all")?.addEventListener("click", () => {
    const state = readState();
    saveArenaState(storageKey, { ...state, mutedModules: [] });
    renderDashboard();
  });
  retryBtn?.addEventListener("click", () => {
    const state = readState();
    const failed = problemRefs.filter((p) => state.records[p.pid]?.status === "failed");
    if (failed.length) void startByPids(failed.map((p) => p.pid), 0, null);
  });
  root.querySelectorAll<HTMLButtonElement>("[data-arena-mod]").forEach((btn) => {
    btn.addEventListener("click", () => openModulePicker(btn.dataset.arenaMod || ""));
  });

  const hideMain = () => { if (dash) dash.hidden = true; if (mods) mods.hidden = true; if (picker) picker.hidden = true; if (sess) sess.hidden = true; };
  if (root.dataset.mockExam === "1" && examEl) {
    const exam = mountArenaExam({
      examEl,
      problemRefs,
      ensureProblems,
      storageKey,
      today,
      playTone: audio.play,
      onHideOthers: hideMain,
      onExit: showHome,
    });
    byId("arena-open-exam")?.addEventListener("click", () => exam.open());
  }

  renderDashboard();
}
