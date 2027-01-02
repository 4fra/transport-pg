import { recordArenaAttempt, type ArenaOutcome } from "./arenaEngine.js";
import { trackEvent } from "./analytics.js";
import {
  DIFF_CLASS,
  DIFF_LABEL,
  formatProblemHtml,
  readArenaState,
  saveArenaState,
  type ClientProblem,
} from "./_arenaHelpers.js";

function buildStrategyBlock(p: ClientProblem): { html: string; order: { html: string; orig: number }[] } {
  if (!p.strategy) return { html: "", order: [] };
  const order = p.strategy.optionsHtml.map((html, orig) => ({ html, orig }));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const html = `<div class="arena-strat"><div class="row-meta mono" style="margin-bottom:6px;color:var(--accent);font-weight:700;">RUCH 0: JAKĄ METODĄ TO RUSZYĆ?</div><div style="display:flex;gap:6px;flex-wrap:wrap;">${order.map((o, i) => `<button class="btn small arena-strat-btn" type="button" data-strat="${i}"><span>${o.html}</span></button>`).join("")}</div><div id="as-strat-fb" class="problem-prose" aria-live="polite" style="margin-top:8px;"></div></div>`;
  return { html, order };
}

export function renderArenaProblem(opts: {
  p: ClientProblem;
  idx: number;
  total: number;
  storageKey: string;
  today: string;
  playTone: (freq: number, dur: number, type?: OscillatorType, vol?: number) => void;
  onNext: () => void;
}): void {
  const { p, idx, total, storageKey, today, playTone, onNext } = opts;
  const byId = (id: string) => document.getElementById(id);
  const diffEl = byId("as-diff");
  const modEl = byId("as-module");
  const posEl = byId("as-pos");
  const body = byId("as-body");
  if (diffEl) { diffEl.textContent = DIFF_LABEL[p.difficulty]; diffEl.className = `badge mono ${DIFF_CLASS[p.difficulty]}`; }
  if (modEl) modEl.textContent = p.moduleTitle;
  if (posEl) posEl.textContent = `${idx + 1} / ${total}`;
  if (!body) return;

  let stepIdx = 0;
  const strat = buildStrategyBlock(p);
  const symbolsBar = p.givenSymbolsHtml.length
    ? `<div class="symbol-bar"><span class="row-meta mono">SYMBOLE W WYNIKU:</span>${p.givenSymbolsHtml.map((s) => `<span class="symbol-chip">${s}</span>`).join("")}</div>`
    : "";

  body.innerHTML = `
    <div class="problem-card">${formatProblemHtml(p.statementHtml)}${symbolsBar}</div>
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
        playTone(ok ? 580 : 200, 0.1, ok ? "sine" : "sawtooth", 0.05);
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
    const sanity = p.sanityCheckHtml
      ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line);"><div class="row-meta mono" style="color:var(--accent);">SPRAWDŹ WZÓR (JEDNOSTKI SI I GRANICE)</div><div class="problem-prose" style="margin-top:4px;overflow-x:auto;">${p.sanityCheckHtml}</div></div>`
      : "";
    box.innerHTML = `<div class="row-meta mono" style="color:var(--ok);">ODPOWIEDŹ</div><div class="problem-prose" style="margin-top:4px;overflow-x:auto;">${formatProblemHtml(p.answerHtml)}</div>${sanity}`;
  };
  const paintSteps = () => {
    const box = byId("as-box-steps");
    const sb = byId("as-btn-step");
    if (!box) return;
    box.hidden = false;
    const showAll = stepIdx < p.stepsHtml.length
      ? `<button class="btn small" type="button" id="as-btn-all" style="margin-top:8px;">Pokaż wszystkie kroki</button>`
      : "";
    const stepItems = p.stepsHtml.slice(0, stepIdx).map((s, si) => {
      const fbd = si === 0 && p.diagramSvg
        ? `<div class="fbd-frame"><div class="row-meta mono" style="margin-bottom:4px;">SCHEMAT SIŁ I OSI</div>${p.diagramSvg}</div>`
        : "";
      return `<li class="problem-prose" style="margin:6px 0;overflow-x:auto;">${fbd}${s}</li>`;
    }).join("");
    box.innerHTML = `<div class="row-meta mono" style="margin-bottom:4px;">ROZWIĄZANIE (${stepIdx}/${p.stepsHtml.length})</div><ol style="margin:4px 0 0 18px;padding:0;">${stepItems}</ol>${showAll}`;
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
      trackEvent("arena_solve", { subject: storageKey.replace("tpg:arena:", ""), difficulty: p.difficulty, outcome });
      playTone(outcome === "solo" ? 640 : outcome === "hint" ? 480 : 190, 0.12, outcome === "fail" ? "sawtooth" : "sine", 0.06);
      onNext();
    });
  });
}
