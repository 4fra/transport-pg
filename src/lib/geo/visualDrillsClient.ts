import { renderPrimitivesSvg } from "./svgBuilder.js";
import type { GeoVisualCard } from "./types.js";

interface GeoPayload {
  visualCards: GeoVisualCard[];
}

function initSignGridTrainer(): void {
  const root = document.getElementById("geo-sign-trainer");
  if (!root || root.dataset.init === "1") return;
  root.dataset.init = "1";

  const gridEl = document.getElementById("geo-sign-grid")!;
  const fbEl = document.getElementById("geo-sign-fb")!;
  const checkBtn = document.getElementById("geo-sign-check");
  const nextBtn = document.getElementById("geo-sign-next");

  let cols: ("+" | "-")[] = ["+", "+", "-"];
  let rows: ("+" | "-")[] = ["+", "-", "+"];
  const selected = new Set<string>();

  const randomSigns = (): ("+" | "-")[] => {
    const arr: ("+" | "-")[] = [0, 1, 2].map(() => (Math.random() < 0.55 ? "+" : "-"));
    if (!arr.includes("+")) arr[0] = "+";
    if (!arr.includes("-")) arr[2] = "-";
    return arr;
  };

  const render = (checked = false): void => {
    const colNames = ["AB", "BC", "CA"];
    const rowNames = ["PQ", "QR", "RP"];
    let html = `<div class="geo-sign-cell head" style="display:flex;align-items:center;justify-content:center;">I \\ II</div>`;
    for (let c = 0; c < 3; c += 1) {
      html += `<div class="geo-sign-cell head" style="display:flex;align-items:center;justify-content:center;">${colNames[c]}(${cols[c]})</div>`;
    }
    for (let r = 0; r < 3; r += 1) {
      html += `<div class="geo-sign-cell head" style="display:flex;align-items:center;justify-content:center;">${rowNames[r]}(${rows[r]})</div>`;
      for (let c = 0; c < 3; c += 1) {
        const key = `${r}-${c}`;
        const shouldBeSolid = rows[r] === "+" && cols[c] === "+";
        const isSel = selected.has(key);
        let cls = "geo-sign-cell";
        if (isSel) cls += " selected";
        if (checked) {
          cls += isSel === shouldBeSolid ? " ok" : " err";
        }
        html += `<button type="button" class="${cls}" data-cell="${key}" aria-pressed="${isSel ? "true" : "false"}">${isSel ? "ciągła" : "kresk."}</button>`;
      }
    }
    gridEl.innerHTML = html;
    gridEl.querySelectorAll<HTMLButtonElement>("[data-cell]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.cell || "";
        if (selected.has(k)) selected.delete(k);
        else selected.add(k);
        fbEl.textContent = "";
        render(false);
      });
    });
  };

  checkBtn?.addEventListener("click", () => {
    let okCount = 0;
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const expected = rows[r] === "+" && cols[c] === "+";
        if (selected.has(`${r}-${c}`) === expected) okCount += 1;
      }
    }
    fbEl.style.color = okCount === 9 ? "var(--ok)" : "var(--warn)";
    fbEl.textContent = okCount === 9
      ? "Idealnie (9/9)! Ciągła gruba jest wyłącznie w kratkach (+, +)."
      : `Poprawnie ${okCount}/9 kratek. Pamiętaj: obie ściany muszą mieć (+).`;
    render(true);
  });

  nextBtn?.addEventListener("click", () => {
    cols = randomSigns();
    rows = randomSigns();
    selected.clear();
    fbEl.textContent = "";
    render(false);
  });

  render(false);
}

export async function initGeoVisualDrills(): Promise<void> {
  initSignGridTrainer();

  const root = document.getElementById("geo-vfc");
  if (!root || root.dataset.init === "1") return;
  root.dataset.init = "1";

  let cards: GeoVisualCard[] = [];
  try {
    const res = await fetch("/data/geo/s1/constructions.json");
    if (!res.ok) return;
    const data = (await res.json()) as GeoPayload;
    cards = data.visualCards ?? [];
  } catch {
    return;
  }
  if (!cards.length) return;

  let idx = 0;
  let flipped = false;
  const counterEl = document.getElementById("geo-vfc-counter")!;
  const catEl = document.getElementById("geo-vfc-cat")!;
  const promptEl = document.getElementById("geo-vfc-prompt")!;
  const stageEl = document.getElementById("geo-vfc-stage")!;
  const ruleEl = document.getElementById("geo-vfc-rule")!;
  const flipBtn = document.getElementById("geo-vfc-flip")!;
  const prevBtn = document.getElementById("geo-vfc-prev")!;
  const nextBtn = document.getElementById("geo-vfc-next")!;

  const render = (): void => {
    const card = cards[idx]!;
    counterEl.textContent = `${idx + 1} / ${cards.length}`;
    catEl.textContent = card.category;
    promptEl.textContent = card.prompt;
    stageEl.innerHTML = renderPrimitivesSvg(
      flipped ? card.backPrimitives : card.frontPrimitives,
      { ariaLabel: card.prompt, highlightAll: flipped },
    );
    ruleEl.hidden = !flipped;
    ruleEl.textContent = card.answerRule;
    flipBtn.textContent = flipped ? "Pokaż pytanie (przód)" : "Pokaż poprawny rysunek";
  };

  flipBtn.addEventListener("click", () => { flipped = !flipped; render(); });
  prevBtn.addEventListener("click", () => { idx = (idx - 1 + cards.length) % cards.length; flipped = false; render(); });
  nextBtn.addEventListener("click", () => { idx = (idx + 1) % cards.length; flipped = false; render(); });
  render();
}
