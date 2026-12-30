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
      return `<div class="geo-constr-item">
        <div style="min-width:0;flex:1;">
          <span class="badge badge-tier-${c.tier.toLowerCase()}">TIER ${c.tier}</span>
          ${isDone ? `<span class="badge" style="border-color:var(--ok);color:var(--ok);margin-left:4px;">Opanowane</span>` : ""}
          <div style="margin-top:4px;"><strong>${c.title}</strong></div>
          <div class="row-meta">${c.familyLabel}, ${c.steps.length - 1} kroków, ~${c.estMin} min</div>
        </div>
        <button class="btn small${activeId === c.id ? " active" : ""}" type="button" data-open-id="${c.id}">
          ${isDone ? "Powtórz →" : "Rysuj →"}
        </button>
      </div>`;
    })
    .join("");
}

export function renderPlayerHtml(
  c: GeoConstruction,
  stepIdx: number,
  isDone: boolean,
  blindMode: boolean,
  lockSteps: boolean,
  examMode: boolean,
): string {
  const totalSteps = c.steps.length - 1;
  const step = c.steps[stepIdx]!;
  const showMax = blindMode && stepIdx > 0 ? stepIdx - 1 : stepIdx;
  const svg = renderGeoSvg(c.steps, showMax, { title: c.title });
  const pct = totalSteps > 0 ? Math.round((stepIdx / totalSteps) * 100) : 100;

  return `
    <div class="section-head">
      <h2 style="font-size:1.05rem;text-transform:none;opacity:1;">${c.title}</h2>
      <button class="btn small" type="button" id="geo-dl-sheet">Pobierz czysty arkusz SVG ↓</button>
    </div>
    <p class="row-meta" style="margin:0 0 8px;">Dane: ${c.givenSummary}</p>
    <details class="fold" style="border-top:0;padding:4px 0 8px;" ${stepIdx === 0 && !examMode ? "open" : ""}>
      <summary>Ruch 0: sprawdź plan przed pierwszą kreską</summary>
      <div style="padding:8px 0;">
        <p style="margin:0 0 8px;"><strong>${c.moveZero.prompt}</strong></p>
        <div style="display:grid;gap:6px;">
          ${c.moveZero.options.map((opt, idx) => `<button class="btn small" type="button" data-mz-opt="${idx}">${idx + 1}. ${opt}</button>`).join("")}
        </div>
        <p id="geo-mz-fb" class="muted" style="margin:8px 0 0;" aria-live="polite"></p>
      </div>
    </details>
    <div class="geo-progress"><div class="geo-progress-fill" style="width:${pct}%"></div></div>
    <div class="geo-controls">
      <button class="btn small" type="button" id="geo-prev" ${stepIdx <= 0 || lockSteps ? "disabled" : ""}>← Poprzedni</button>
      <span class="badge mono">${stepIdx === 0 ? "Krok 0 (dane)" : `Krok ${stepIdx} / ${totalSteps}`}</span>
      <button class="btn small primary" type="button" id="geo-next" ${stepIdx >= totalSteps || lockSteps ? "disabled" : ""}>Następny krok →</button>
      <button class="btn small" type="button" id="geo-show-all" ${lockSteps ? "disabled" : ""}>Całość</button>
      ${!lockSteps && stepIdx > 0 ? `<button class="btn small${blindMode ? " active" : ""}" type="button" id="geo-blind">${blindMode ? "Pokaż nową linię" : "Ukryj nową linię"}</button>` : ""}
    </div>
    <div class="geo-stage">${svg}</div>
    ${lockSteps ? `<p class="muted">Tryb kolokwium: narysuj zadanie na kartce lub w Xournal++, potem kliknij "Zakończ i sprawdź kroki".</p>` : `
    <div class="geo-step-meta">
      <div><div class="row-meta">Co rysujesz</div><div><strong>${step.title}:</strong> ${step.action}</div></div>
      <div><div class="row-meta">Narzędzie i linia</div><div>${step.tool}</div></div>
      <div><div class="row-meta">Pułapka kroku</div><div>${step.pitfall ?? "Pilnuj dokładności przecięć i kątów prostych."}</div></div>
    </div>`}
    <div class="geo-controls" style="margin-top:12px;">
      <button class="btn small${isDone ? " active" : ""}" type="button" id="geo-mark-done">${isDone ? "Opanowane ✓ (cofnij)" : "Oznacz jako opanowane"}</button>
    </div>`;
}
