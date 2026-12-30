import { computeArenaStats, pickDailySet, recordArenaAttempt, type ArenaOutcome } from "./arenaEngine.js";
import {
  createArenaTone,
  DIFF_CLASS,
  DIFF_LABEL,
  readArenaState,
  saveArenaState,
  todayWarsaw,
  type ClientProblem,
} from "./_arenaHelpers.js";

function renderStrategyHtml(p: ClientProblem): { html: string; order: { html: string; orig: number }[] } {
  if (!p.strategy) return { html: "", order: [] };
  const order = p.strategy.optionsHtml.map((html, orig) => ({ html, orig }));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const html = `<div style="margin:12px 0;padding:10px;border:1px solid var(--accent);background:var(--soft);"><div class="row-meta mono" style="margin-bottom:6px;color:var(--accent);font-weight:700;">RUCH 0: JAKĄ METODĄ TO RUSZYĆ?</div><div style="display:flex;gap:6px;flex-wrap:wrap;">${order.map((o, i) => `<button class="btn small" type="button" data-strat="${i}">${o.html}</button>`).join("")}</div><div id="as-strat-fb" style="margin-top:8px;"></div></div>`;
  return { html, order };
}

export function mountProblemArena(root: HTMLElement): void {
  const problems = JSON.parse(root.dataset.problems || "[]") as ClientProblem[];
  const storageKey = `tpg:arena:${root.dataset.subjectKey || "s1/default"}`;
  const today = todayWarsaw();
  const audio = createArenaTone();

  const byId = (id: string) => document.getElementById(id);
  const soundBtn = byId("arena-sound-btn");
  const dash = byId("arena-dashboard");
  const mods = byId("arena-modules");
  const sess = byId("arena-session");
  const body = byId("as-body");
  const diffEl = byId("as-diff");
  const modEl = byId("as-module");
  const posEl = byId("as-pos");
  const dailyListEl = byId("arena-daily-list");
  const retryBtn = byId("arena-retry-failed") as HTMLButtonElement | null;
  const scopeSum = byId("arena-scope-summary");
  const scopeChips = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-scope-mod]"));
  const allModSlugs = scopeChips.map((c) => c.dataset.scopeMod || "").filter(Boolean);

  const dateEl = byId("arena-daily-date");
  if (dateEl) dateEl.textContent = today;
  if (soundBtn) {
    soundBtn.textContent = audio.isOn() ? "Dźwięk: WŁ" : "Dźwięk: WYŁ";
    soundBtn.addEventListener("click", () => {
      soundBtn.textContent = audio.toggle() ? "Dźwięk: WŁ" : "Dźwięk: WYŁ";
    });
  }

  let queue: ClientProblem[] = [];
  let idx = 0;

  function renderDashboard(): void {
    const state = readArenaState(storageKey);
    const st = computeArenaStats(problems, state, today);
    const setText = (id: string, txt: string) => { const el = byId(id); if (el) el.textContent = txt; };
    setText("arena-mastered", `${st.mastered} / ${st.total}`);
    setText("arena-active7", `${st.active7} / 7 dni`);
    setText("arena-today", `${Math.min(3, st.todayCount)} / 3`);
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
    if (scopeSum) scopeSum.textContent = `Wybierz działy (${activeCount}/${allModSlugs.length})`;
    for (const chip of scopeChips) {
      chip.classList.toggle("active", !muted.has(chip.dataset.scopeMod || ""));
    }
    const daily = pickDailySet(problems, state, today);
    if (!daily.length) {
      dailyListEl.innerHTML = `<div class="muted" style="padding:8px;">Wybierz przynajmniej jeden dział powyżej.</div>`;
      return;
    }
    dailyListEl.innerHTML = daily
      .map((p, i) => {
        const rec = state.records[p.pid];
        const status = rec?.status === "mastered" ? "✓ OPANOWANE" : rec?.status === "learning" ? "◐ Z PODPOWIEDZIĄ" : rec?.status === "failed" ? "✗ DO POPRAWY" : "DO ZROBIENIA";
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--line);background:var(--bg);"><div style="min-width:0;flex:1;"><span class="badge ${DIFF_CLASS[p.difficulty]} mono">${i + 1}. ${DIFF_LABEL[p.difficulty]}</span> <strong style="margin-left:6px;">${p.moduleTitle}</strong></div><div style="display:flex;gap:8px;align-items:center;"><span class="row-meta mono">${status}</span><button class="btn small" type="button" data-daily-idx="${i}">Otwórz</button></div></div>`;
      })
      .join("");
    dailyListEl.querySelectorAll<HTMLButtonElement>("[data-daily-idx]").forEach((btn) => {
      btn.addEventListener("click", () => startQueue(daily, Number(btn.dataset.dailyIdx)));
    });
  }

  function closeSession(): void {
    if (sess) sess.hidden = true;
    if (dash) dash.hidden = false;
    if (mods) mods.hidden = false;
    renderDashboard();
  }

  function startQueue(list: ClientProblem[], startAt = 0): void {
    if (!list.length) return;
    queue = list;
    idx = startAt;
    if (dash) dash.hidden = true;
    if (mods) mods.hidden = true;
    if (sess) sess.hidden = false;
    renderProblem();
  }

  function renderProblem(): void {
    if (idx >= queue.length) {
      audio.play(523, 0.14);
      window.setTimeout(() => audio.play(659, 0.16), 110);
      closeSession();
      return;
    }
    const p = queue[idx]!;
    if (diffEl) { diffEl.textContent = DIFF_LABEL[p.difficulty]; diffEl.className = `badge mono ${DIFF_CLASS[p.difficulty]}`; }
    if (modEl) modEl.textContent = p.moduleTitle;
    if (posEl) posEl.textContent = `${idx + 1} / ${queue.length}`;
    if (!body) return;

    let stepIdx = 0;
    const strat = renderStrategyHtml(p);

    body.innerHTML = `
      <div class="formula-box" style="margin-bottom:10px;font-size:1rem;">${p.statementHtml}</div>
      ${strat.html}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;">
        ${p.formulasHtml.length || p.hintsHtml.length ? `<button class="btn small" type="button" id="as-btn-help">Wzory i podpowiedź</button>` : ""}
        <button class="btn small" type="button" id="as-btn-step">Krok 1 z ${p.stepsHtml.length}</button>
        <button class="btn small" type="button" id="as-btn-ans">Odpowiedź</button>
      </div>
      <div id="as-box-help" hidden style="margin:8px 0;padding:10px;border:1px solid var(--warn);background:var(--soft);"></div>
      <div id="as-box-steps" hidden style="margin:8px 0;padding:10px;border:1px solid var(--line);"></div>
      <div id="as-box-ans" hidden style="margin:8px 0;padding:10px;border:1px solid var(--ok);background:var(--soft);"></div>
      <div style="border-top:1px solid var(--line);margin-top:14px;padding-top:12px;">
        <div class="row-meta mono" style="margin-bottom:6px;">JAK POSZŁO NA KARTCE?</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;">
          <button class="btn primary" type="button" data-rate="solo" style="min-height:44px;justify-content:center;">Samodzielnie ✓</button>
          <button class="btn" type="button" data-rate="hint" style="min-height:44px;justify-content:center;">Z podpowiedzią</button>
          <button class="btn" type="button" data-rate="fail" style="min-height:44px;justify-content:center;">Nie wyszło</button>
        </div>
      </div>`;

    if (p.strategy) {
      let locked = false;
      body.querySelectorAll<HTMLButtonElement>("[data-strat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (locked) return;
          locked = true;
          const ok = strat.order[Number(btn.dataset.strat)]!.orig === p.strategy!.correctIndex;
          audio.play(ok ? 580 : 200, 0.1, ok ? "sine" : "sawtooth", 0.05);
          body.querySelectorAll<HTMLButtonElement>("[data-strat]").forEach((b, bi) => {
            b.disabled = true;
            if (strat.order[bi]!.orig === p.strategy!.correctIndex) b.style.borderColor = "var(--ok)";
            else if (bi === Number(btn.dataset.strat)) b.style.borderColor = "var(--danger)";
          });
          const fb = byId("as-strat-fb");
          if (fb) fb.innerHTML = `<strong style="color:${ok ? "var(--ok)" : "var(--danger)"};">${ok ? "Dobra strategia ✓" : "Inna metoda"}</strong>: ${p.strategy!.whyHtml}`;
        });
      });
    }

    const showAns = (toggle: boolean) => {
      const box = byId("as-box-ans");
      if (!box) return;
      box.hidden = toggle ? !box.hidden : false;
      box.innerHTML = `<div class="row-meta mono" style="color:var(--ok);">ODPOWIEDŹ</div><div style="margin-top:4px;overflow-x:auto;">${p.answerHtml}</div>`;
    };
    const paintSteps = () => {
      const box = byId("as-box-steps");
      const sb = byId("as-btn-step");
      if (!box) return;
      box.hidden = false;
      const showAll = stepIdx < p.stepsHtml.length
        ? `<button class="btn small" type="button" id="as-btn-all" style="margin-top:8px;">Pokaż wszystkie kroki</button>`
        : "";
      box.innerHTML = `<div class="row-meta mono" style="margin-bottom:4px;">ROZWIĄZANIE (${stepIdx}/${p.stepsHtml.length})</div><ol style="margin:4px 0 0 18px;padding:0;">${p.stepsHtml.slice(0, stepIdx).map((s) => `<li style="margin:6px 0;overflow-x:auto;">${s}</li>`).join("")}</ol>${showAll}`;
      byId("as-btn-all")?.addEventListener("click", () => { stepIdx = p.stepsHtml.length; paintSteps(); showAns(false); });
      if (sb) sb.textContent = stepIdx < p.stepsHtml.length ? `Krok ${stepIdx + 1} z ${p.stepsHtml.length}` : "Gotowe (wszystkie kroki)";
    };

    byId("as-btn-help")?.addEventListener("click", () => {
      const box = byId("as-box-help");
      if (!box) return;
      box.hidden = !box.hidden;
      const formPart = p.formulasHtml.length
        ? `<div class="row-meta mono" style="margin-bottom:4px;">WZORY</div>${p.formulasHtml.map((f) => `<div class="formula-box" style="margin:4px 0;">${f}</div>`).join("")}`
        : "";
      const hintPart = p.hintsHtml.length
        ? `<div class="row-meta mono" style="margin:${formPart ? "8px" : "0"} 0 4px;color:var(--warn);">PODPOWIEDŹ</div>${p.hintsHtml.map((h) => `<div style="margin:4px 0;">${h}</div>`).join("")}`
        : "";
      box.innerHTML = `${formPart}${hintPart}`;
    });
    byId("as-btn-step")?.addEventListener("click", () => { if (stepIdx < p.stepsHtml.length) { stepIdx += 1; paintSteps(); } });
    byId("as-btn-ans")?.addEventListener("click", () => showAns(true));

    body.querySelectorAll<HTMLButtonElement>("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const outcome = btn.dataset.rate as ArenaOutcome;
        saveArenaState(storageKey, recordArenaAttempt(readArenaState(storageKey), p.pid, outcome, today));
        audio.play(outcome === "solo" ? 640 : outcome === "hint" ? 480 : 190, 0.12, outcome === "fail" ? "sawtooth" : "sine", 0.06);
        idx += 1;
        renderProblem();
      });
    });
  }

  byId("as-quit")?.addEventListener("click", closeSession);
  byId("arena-start-daily")?.addEventListener("click", () => startQueue(pickDailySet(problems, readArenaState(storageKey), today), 0));
  byId("arena-random-warmup")?.addEventListener("click", () => {
    const muted = new Set(readArenaState(storageKey).mutedModules ?? []);
    const warm = problems.filter((p) => p.difficulty === 1 && !muted.has(p.moduleSlug));
    const pool = warm.length ? warm : problems.filter((p) => p.difficulty === 1);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) startQueue([pick], 0);
  });
  for (const chip of scopeChips) {
    chip.addEventListener("click", () => {
      const slug = chip.dataset.scopeMod || "";
      const state = readArenaState(storageKey);
      const next = new Set(state.mutedModules ?? []);
      if (next.has(slug)) next.delete(slug);
      else if (allModSlugs.length - next.size > 1) next.add(slug);
      saveArenaState(storageKey, { ...state, mutedModules: [...next] });
      renderDashboard();
    });
  }
  byId("arena-scope-all")?.addEventListener("click", () => {
    const state = readArenaState(storageKey);
    saveArenaState(storageKey, { ...state, mutedModules: [] });
    renderDashboard();
  });
  retryBtn?.addEventListener("click", () => {
    const state = readArenaState(storageKey);
    const failed = problems.filter((p) => state.records[p.pid]?.status === "failed");
    if (failed.length) startQueue(failed, 0);
  });
  root.querySelectorAll<HTMLButtonElement>("[data-arena-daily-mod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.arenaDailyMod || "";
      startQueue(pickDailySet(problems, readArenaState(storageKey), today, slug), 0);
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-arena-mod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slug = btn.dataset.arenaMod || "";
      startQueue(problems.filter((p) => p.moduleSlug === slug).sort((a, b) => a.difficulty - b.difficulty), 0);
    });
  });

  renderDashboard();
}
