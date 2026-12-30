import { renderGeoSvg } from "./svgBuilder.js";
import type { GeoConstruction } from "./types.js";

export function downloadPrintableSheet(c: GeoConstruction): void {
  const svg = renderGeoSvg(c.steps, 0, { printable: true, title: c.title });
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${c.id}-arkusz.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderConstructionListHtml(
  rows: GeoConstruction[],
  done: Record<string, boolean>,
  activeId: string | null,
): string {
  return rows
    .map((c) => {
      const isDone = Boolean(done[c.id]);
      return `<li>
        <div style="min-width:0;flex:1;">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <strong>${c.title}</strong>
            <span class="badge badge-tier-${c.tier.toLowerCase()}">TIER ${c.tier}</span>
            ${isDone ? `<span class="badge" style="border-color:var(--ok);color:var(--ok);">Opanowane</span>` : ""}
          </div>
          <div class="row-meta" style="margin-top:3px;">${c.familyLabel}, ${c.steps.length - 1} kroków, ~${c.estMin} min</div>
        </div>
        <button class="btn small${activeId === c.id ? " active" : ""}" type="button" data-open-id="${c.id}">
          ${isDone ? "Powtórz →" : "Rysuj →"}
        </button>
      </li>`;
    })
    .join("");
}

export interface PlayerRenderOpts {
  stepIdx: number;
  isDone: boolean;
  blindMode: boolean;
  lockSteps: boolean;
  hasNextConstruction: boolean;
  mzPick: number | null;
}

export function renderPlayerHtml(c: GeoConstruction, opts: PlayerRenderOpts): string {
  const { stepIdx, isDone, blindMode, lockSteps, hasNextConstruction, mzPick } = opts;
  const totalSteps = c.steps.length - 1;
  const step = c.steps[stepIdx]!;
  const showMax = blindMode && stepIdx > 0 ? stepIdx - 1 : stepIdx;
  const svg = renderGeoSvg(c.steps, showMax, { title: c.title });
  const mzAnswered = mzPick !== null;
  const mzOk = mzPick === c.moveZero.correctIndex;

  const sidePanel = lockSteps
    ? `<div class="geo-step-box">
        <div class="geo-step-block">
          <div class="row-meta" style="margin-bottom:4px;">Tryb kolokwium próbnego</div>
          <div>Narysuj całe zadanie na kartce lub w Xournal++. Gdy skończysz wszystkie 4 zadania, kliknij <strong>Zakończ i sprawdź kroki</strong>.</div>
        </div>
      </div>`
    : stepIdx === 0
      ? `<div class="geo-step-box">
          <div class="geo-step-block">
            <div class="row-meta" style="margin-bottom:4px;">Ruch 0: sprawdź plan przed pierwszą kreską</div>
            <div><strong>${c.moveZero.prompt}</strong></div>
            <div class="geo-mz-list">
              ${c.moveZero.options
                .map((opt, idx) => {
                  const cls =
                    mzAnswered && idx === mzPick
                      ? mzOk
                        ? " is-correct"
                        : " is-wrong"
                      : "";
                  return `<button class="btn geo-mz-btn${cls}" type="button" data-mz-opt="${idx}"><span class="geo-mz-key">[${idx + 1}]</span><span>${opt}</span></button>`;
                })
                .join("")}
            </div>
          </div>
          <p id="geo-mz-fb" class="geo-mz-fb" aria-live="polite"${mzAnswered ? ` style="color:${mzOk ? "var(--ok)" : "var(--danger)"}"` : " hidden"}>${mzAnswered ? `${mzOk ? "Dobrze! " : "Pudło. "}${c.moveZero.why}` : ""}</p>
          <div class="geo-controls">
            <button class="btn small primary" type="button" id="geo-start-step1">Przejdź do Kroku 1 →</button>
          </div>
        </div>`
      : `<div class="geo-step-box">
          <div class="geo-step-block">
            <div class="row-meta" style="margin-bottom:3px;">Co rysujesz</div>
            <div><strong>${step.title}:</strong> ${step.action}</div>
          </div>
          <div class="geo-step-block">
            <div class="row-meta" style="margin-bottom:3px;">Narzędzie i linia</div>
            <div>${step.tool}</div>
          </div>
          <div class="geo-step-block">
            <div class="row-meta" style="margin-bottom:3px;">Pułapka kroku</div>
            <div>${step.pitfall ?? "Pilnuj dokładności przecięć i kątów prostych."}</div>
          </div>
        </div>`;

  return `
    <div style="margin-bottom:10px;">
      <h2 style="font-size:1.1rem;text-transform:none;opacity:1;margin:0 0 4px;">${c.title}</h2>
      <p class="row-meta" style="margin:0;">Dane: ${c.givenSummary}</p>
    </div>
    <div class="geo-session-grid">
      <div class="geo-canvas-col">
        <div class="geo-stage">${svg}</div>
        <div class="geo-controls">
          <button class="btn small" type="button" id="geo-prev" ${stepIdx <= 0 || lockSteps ? "disabled" : ""}>← Poprzedni</button>
          <span class="badge mono">${stepIdx === 0 ? "Krok 0 / " + totalSteps : `Krok ${stepIdx} / ${totalSteps}`}</span>
          <button class="btn small primary" type="button" id="geo-next" ${stepIdx >= totalSteps || lockSteps ? "disabled" : ""}>Następny krok →</button>
          <button class="btn small" type="button" id="geo-show-all" ${lockSteps ? "disabled" : ""}>Całość</button>
          ${!lockSteps && stepIdx > 0 ? `<button class="btn small${blindMode ? " active" : ""}" type="button" id="geo-blind">${blindMode ? "Pokaż nową linię" : "Ukryj nową linię"}</button>` : ""}
        </div>
        <div class="geo-legend" aria-label="Legenda linii">
          <span class="geo-legend-item"><span class="geo-swatch geo-swatch-thin"></span>Odnosząca</span>
          <span class="geo-legend-item"><span class="geo-swatch geo-swatch-bold"></span>Widoczna</span>
          <span class="geo-legend-item"><span class="geo-swatch geo-swatch-dashed"></span>Zasłonięta</span>
          <span class="geo-legend-item"><span class="geo-swatch geo-swatch-accent"></span>Nowy krok</span>
        </div>
      </div>
      <div class="geo-side-panel">
        ${sidePanel}
        <div class="geo-controls">
          <button class="btn small${isDone ? " active" : ""}" type="button" id="geo-mark-done">${isDone ? "Opanowane ✓ (cofnij)" : "Oznacz jako opanowane ✓"}</button>
          ${hasNextConstruction ? `<button class="btn small" type="button" id="geo-next-constr">Następna konstrukcja →</button>` : ""}
        </div>
      </div>
    </div>`;
}
