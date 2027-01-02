import {
  pickMockExamSet,
  recordArenaAttempt,
  type ArenaOutcome,
  type ArenaProblemRef,
  type MockExamPreset,
} from "./arenaEngine.js";
import { trackEvent } from "./analytics.js";
import { readArenaState, saveArenaState, type ClientProblem } from "./_arenaHelpers.js";

type RefWithTitle = ArenaProblemRef & { moduleTitle: string };

const EXAM_DURATION_SEC = 90 * 60;
const PRESETS: { id: MockExamPreset; label: string }[] = [
  { id: "kolokwium-1", label: "Kolokwium I: Mechanika (4 działy)" },
  { id: "kolokwium-2", label: "Kolokwium II: Drgania i Fale" },
  { id: "all", label: "Pełny przekrój (6 działów)" },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function mountArenaExam(opts: {
  examEl: HTMLElement;
  problemRefs: RefWithTitle[];
  ensureProblems: () => Promise<ClientProblem[] | null>;
  storageKey: string;
  today: string;
  playTone: (freq: number, dur: number, type?: OscillatorType, vol?: number) => void;
  onHideOthers: () => void;
  onExit: () => void;
}): { open: () => void } {
  const { examEl, problemRefs, ensureProblems, storageKey, today, playTone, onHideOthers, onExit } = opts;
  let preset: MockExamPreset = "kolokwium-1";
  let salt = 0;
  let chosen: ClientProblem[] = [];
  let activeIdx = 0;
  let remaining = EXAM_DURATION_SEC;
  let paused = false;
  let timerId: number | null = null;
  let scores: (number | null)[] = [];

  const stopTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const leave = () => {
    stopTimer();
    examEl.hidden = true;
    onExit();
  };

  const symbolsHtml = (p: ClientProblem) =>
    p.givenSymbolsHtml.length
      ? `<div class="symbol-bar"><span class="row-meta mono">DANE SYMBOLE (użyj w wyniku):</span>${p.givenSymbolsHtml.map((s) => `<span class="symbol-chip">${s}</span>`).join("")}</div>`
      : "";

  function renderSetup(): void {
    stopTimer();
    const preview = pickMockExamSet(problemRefs, preset, salt);
    examEl.innerHTML = `
      <div class="section-head" style="margin-bottom:8px;">
        <h2 style="text-transform:none;font-size:1.05rem;">Kolokwium próbne (4 zadania, 90 min, 20 pkt)</h2>
        <button class="btn small" type="button" id="ex-back">Wróć</button>
      </div>
      <div class="row-meta" style="margin-bottom:10px;">
        Zasady: zero podpowiedzi w trakcie pisania, rozwiązania symboliczne na kartce, sprawdź jednostki SI. Próg zaliczenia: 50% (10 / 20 pkt).
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        ${PRESETS.map((pr) => `<button class="btn small${preset === pr.id ? " active" : ""}" type="button" data-ex-preset="${pr.id}">${pr.label}</button>`).join("")}
      </div>
      <ol style="margin:0 0 12px 20px;padding:0;">
        ${preview.map((r) => `<li style="margin:4px 0;"><strong>${r.moduleTitle}</strong> <span class="row-meta mono">(5 pkt)</span></li>`).join("")}
      </ol>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn primary" type="button" id="ex-start" style="min-height:44px;">Start kolokwium (90:00) →</button>
        <button class="btn" type="button" id="ex-reroll" style="min-height:44px;">Losuj inny zestaw</button>
      </div>`;
    examEl.querySelector("#ex-back")?.addEventListener("click", leave);
    examEl.querySelector("#ex-reroll")?.addEventListener("click", () => { salt += 1; renderSetup(); });
    examEl.querySelectorAll<HTMLButtonElement>("[data-ex-preset]").forEach((b) => {
      b.addEventListener("click", () => { preset = b.dataset.exPreset as MockExamPreset; renderSetup(); });
    });
    examEl.querySelector("#ex-start")?.addEventListener("click", () => void startExam(preview.map((r) => r.pid)));
  }

  function renderWriting(): void {
    const p = chosen[activeIdx]!;
    examEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div class="exam-tabs">
          ${chosen.map((_, i) => `<button class="btn small${i === activeIdx ? " active" : ""}" type="button" data-ex-tab="${i}">Zad. ${i + 1}</button>`).join("")}
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <span class="exam-timer${remaining <= 600 ? " low" : ""}" id="ex-timer">${fmtTime(remaining)}</span>
          <button class="btn small" type="button" id="ex-pause">${paused ? "Wznów" : "Pauza"}</button>
          <button class="btn small primary" type="button" id="ex-finish">Zakończ i sprawdź</button>
          <button class="btn small" type="button" id="ex-quit">Wyjdź</button>
        </div>
      </div>
      <div class="row-meta mono" style="margin-bottom:8px;">
        Wyniki podaj symbolicznie, używając wyłącznie danych z treści. Sprawdź jednostki SI. (4 zadania x 5 pkt = 20 pkt, próg 50% = 10 pkt)
      </div>
      <div style="padding:10px 12px;border:1px solid var(--line-strong);background:var(--soft);">
        <div class="row-meta mono" style="margin-bottom:6px;">ZADANIE ${activeIdx + 1} / ${chosen.length} (5 PKT)</div>
        <div class="formula-box" style="font-size:1rem;background:var(--bg);">${p.statementHtml}</div>
        ${symbolsHtml(p)}
      </div>`;
    examEl.querySelectorAll<HTMLButtonElement>("[data-ex-tab]").forEach((b) => {
      b.addEventListener("click", () => { activeIdx = Number(b.dataset.exTab); renderWriting(); });
    });
    examEl.querySelector("#ex-pause")?.addEventListener("click", () => { paused = !paused; renderWriting(); });
    examEl.querySelector("#ex-finish")?.addEventListener("click", () => renderReview());
    examEl.querySelector("#ex-quit")?.addEventListener("click", leave);
  }

  function renderReview(): void {
    stopTimer();
    const elapsed = EXAM_DURATION_SEC - remaining;
    const sum = scores.reduce<number>((acc, v) => acc + (v ?? 0), 0);
    const pct = Math.round((sum / (chosen.length * 5)) * 100);
    const pass = sum >= chosen.length * 2.5;
    const cards = chosen.map((p, i) => {
      const steps = p.stepsHtml.map((s, si) => {
        const fbd = si === 0 && p.diagramSvg ? `<div class="fbd-frame"><div class="row-meta mono" style="margin-bottom:4px;">SCHEMAT SIŁ I OSI</div>${p.diagramSvg}</div>` : "";
        return `<li style="margin:6px 0;overflow-x:auto;">${fbd}${s}</li>`;
      }).join("");
      const sanity = p.sanityCheckHtml
        ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line);"><div class="row-meta mono" style="color:var(--accent);">SPRAWDŹ WZÓR (JEDNOSTKI SI I GRANICE)</div><div style="margin-top:4px;">${p.sanityCheckHtml}</div></div>`
        : "";
      const btns = [0, 1, 2, 3, 4, 5].map((pt) =>
        `<button class="btn small exam-score-btn${scores[i] === pt ? " active" : ""}" type="button" data-ex-score="${i}:${pt}">${pt}</button>`,
      ).join("");
      return `<article style="border-top:1px solid var(--line);padding:12px 0;">
        <div class="section-head" style="margin-bottom:6px;">
          <strong>Zadanie ${i + 1}: ${p.moduleTitle}</strong>
          <span class="badge mono">${scores[i] ?? 0} / 5 pkt</span>
        </div>
        <div class="formula-box" style="margin-bottom:6px;">${p.statementHtml}</div>
        ${symbolsHtml(p)}
        <details class="fold" open><summary>Rozwiązanie wzorcowe i sprawdzenie</summary>
          <ol style="margin:8px 0 8px 18px;padding:0;">${steps}</ol>
          <div style="padding:10px;border:1px solid var(--ok);background:var(--soft);">
            <div class="row-meta mono" style="color:var(--ok);">ODPOWIEDŹ</div>
            <div style="margin-top:4px;overflow-x:auto;">${p.answerHtml}</div>${sanity}
          </div>
        </details>
        <div class="exam-score-row"><span class="row-meta mono">OCENA (PKT):</span>${btns}</div>
      </article>`;
    }).join("");

    examEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid var(--line-strong);">
        <div>
          <strong class="mono" style="font-size:1.15rem;">Wynik: ${sum} / ${chosen.length * 5} pkt (${pct}%)</strong>
          <span class="badge ${pass ? "badge-zaliczenie" : "badge-egzamin"}" style="margin-left:8px;">${pass ? "ZALICZONE" : "DO POPRAWY"}</span>
          <div class="row-meta mono" style="margin-top:4px;">Czas pisania: ${fmtTime(elapsed)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn primary" type="button" id="ex-save">Zapisz wynik w Arenie</button>
          <button class="btn" type="button" id="ex-quit">Wyjdź bez zapisu</button>
        </div>
      </div>${cards}`;

    examEl.querySelectorAll<HTMLButtonElement>("[data-ex-score]").forEach((b) => {
      b.addEventListener("click", () => {
        const [ii, pt] = (b.dataset.exScore || "0:0").split(":").map(Number);
        scores[ii!] = pt!;
        renderReview();
      });
    });
    examEl.querySelector("#ex-quit")?.addEventListener("click", leave);
    examEl.querySelector("#ex-save")?.addEventListener("click", () => {
      let state = readArenaState(storageKey);
      chosen.forEach((p, i) => {
        const pt = scores[i] ?? 0;
        const outcome: ArenaOutcome = pt === 5 ? "solo" : pt >= 3 ? "hint" : "fail";
        state = recordArenaAttempt(state, p.pid, outcome, today);
      });
      saveArenaState(storageKey, state);
      const total = scores.reduce<number>((a, v) => a + (v ?? 0), 0);
      trackEvent("arena_mock_exam", { subject: storageKey.replace("tpg:arena:", ""), preset, score: total, max: chosen.length * 5 });
      playTone(total >= chosen.length * 2.5 ? 640 : 220, 0.14, "sine", 0.06);
      leave();
    });
  }

  async function startExam(pids: string[]): Promise<void> {
    examEl.innerHTML = `<p class="muted mono">Ładowanie arkusza...</p>`;
    const all = await ensureProblems();
    if (!all) { renderSetup(); return; }
    const byPid = new Map(all.map((p) => [p.pid, p]));
    chosen = pids.map((id) => byPid.get(id)).filter((p): p is ClientProblem => Boolean(p));
    if (!chosen.length) { renderSetup(); return; }
    scores = chosen.map(() => 0);
    activeIdx = 0;
    remaining = EXAM_DURATION_SEC;
    paused = false;
    stopTimer();
    timerId = window.setInterval(() => {
      if (paused) return;
      remaining -= 1;
      const tEl = examEl.querySelector("#ex-timer");
      if (tEl) {
        tEl.textContent = fmtTime(remaining);
        tEl.classList.toggle("low", remaining <= 600);
      }
      if (remaining <= 0) {
        playTone(330, 0.25, "sawtooth", 0.07);
        renderReview();
      }
    }, 1000);
    renderWriting();
  }

  return {
    open: () => {
      onHideOthers();
      examEl.hidden = false;
      renderSetup();
    },
  };
}
