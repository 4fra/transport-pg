import {
  applyAnswer,
  computePgGrade,
  computeSubjectReadiness,
  requeueWrong,
  selectDrillBatch,
  shuffleOptions,
  type MasteryMap,
} from "./drillEngine.js";
import { loadCachedJson } from "./_jsonLoader.js";
import { trackEvent } from "./analytics.js";

interface QuestionRef { qid: string; moduleSlug: string; }

interface ClientQuestion {
  qid: string;
  moduleSlug: string;
  moduleTitle: string;
  reportHref: string;
  promptHtml: string;
  optionsHtml: string[];
  correctIndex: number;
  explanationHtml: string;
  _retried?: boolean;
}

const readJson = <T>(k: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(k) || "") as T; } catch { return fallback; }
};
const saveJson = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    (window as unknown as { __tpgWarnStorage?: () => void }).__tpgWarnStorage?.();
  }
};

function createTone() {
  let ctx: AudioContext | null = null;
  let on = localStorage.getItem("tpg:sound") !== "off";
  const play = (freq: number, dur: number, type: OscillatorType = "sine", vol = 0.08) => {
    if (!on) return;
    try {
      ctx = ctx || new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.stop(ctx.currentTime + dur);
    } catch { /* audio optional */ }
  };
  return {
    play,
    isOn: () => on,
    toggle: () => { on = !on; localStorage.setItem("tpg:sound", on ? "on" : "off"); return on; },
  };
}

function fmtTime(s: number): string {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function mountSubjectDrill(root: HTMLElement): void {
  const questionRefs = JSON.parse(root.dataset.questionRefs || "[]") as QuestionRef[];
  const questionsUrl = root.dataset.questionsUrl || "";
  const subjectSlug = (root.dataset.subjectKey || "").split("/")[1] || "";
  const daysRaw = root.dataset.examDays ?? "";
  const daysUntilExam = daysRaw !== "" ? Number(daysRaw) : null;
  const passThreshold = Number(root.dataset.passThreshold || 51);
  const examCount = Number(root.dataset.examCount || 10);
  const audio = createTone();

  const soundBtn = document.getElementById("drill-sound-btn");
  const dash = document.getElementById("drill-dashboard");
  const sess = document.getElementById("drill-session");
  const sum = document.getElementById("drill-summary");
  const mods = document.getElementById("drill-modules");
  const body = document.getElementById("ds-body");
  const progEl = document.getElementById("ds-progress");
  const barEl = document.getElementById("ds-bar");
  const modeEl = document.getElementById("ds-mode");
  const streakEl = document.getElementById("ds-streak");
  const timerEl = document.getElementById("ds-timer");

  if (soundBtn) {
    soundBtn.textContent = audio.isOn() ? "Dźwięk: WŁ" : "Dźwięk: WYŁ";
    soundBtn.addEventListener("click", () => {
      soundBtn.textContent = audio.toggle() ? "Dźwięk: WŁ" : "Dźwięk: WYŁ";
    });
  }

  let loadedQuestions: ClientQuestion[] | null = null;
  let queue: ClientQuestion[] = [];
  let idx = 0;
  let mode: "drill" | "exam" = "drill";
  let answered = false;
  let streak = 0;
  let correctFirst = 0;
  let initialTotal = 0;
  let startMs = 0;
  let tickId: number | undefined;
  let beforeDone = 0;
  let wrongMods: Record<string, { slug: string; title: string; report: string; c: number }> = {};
  let wrongQs: ClientQuestion[] = [];

  function refreshStats() {
    const mastery = readJson<MasteryMap>("tpg:mastery", {});
    const st = computeSubjectReadiness(questionRefs, mastery);
    const lbl = document.getElementById("drill-readiness-label");
    const bar = document.getElementById("drill-readiness-bar");
    if (lbl) lbl.textContent = `${st.mastered} / ${st.total} (${st.percent}%)`;
    if (bar) bar.style.width = `${st.percent}%`;
    for (const li of root.querySelectorAll<HTMLElement>("[data-mod-slug]")) {
      const badge = li.querySelector("[data-mod-mastery]");
      const ms = st.byModule[li.dataset.modSlug || ""];
      if (badge && ms) badge.textContent = `${ms.mastered} / ${ms.total}`;
    }
    return st;
  }

  function closeSession() {
    clearInterval(tickId);
    if (sess) sess.hidden = true;
    if (sum) sum.hidden = true;
    if (dash) dash.hidden = false;
    if (mods) mods.hidden = false;
    refreshStats();
  }

  function prepareQ(q: ClientQuestion, retried = false): ClientQuestion {
    const shuffled = shuffleOptions(q.optionsHtml, q.correctIndex);
    return { ...q, optionsHtml: shuffled.options, correctIndex: shuffled.correctIndex, _retried: retried };
  }

  async function startSession(nextMode: "drill" | "exam", modSlug?: string, custom?: ClientQuestion[]) {
    let pool: ClientQuestion[] = custom ?? loadedQuestions ?? [];
    if (!custom?.length && !loadedQuestions) {
      if (dash) dash.hidden = true;
      if (mods) mods.hidden = true;
      if (sum) sum.hidden = true;
      if (sess) sess.hidden = false;
      if (body) body.innerHTML = `<p class="muted mono">Ładowanie pytań...</p>`;
      try {
        loadedQuestions = await loadCachedJson<ClientQuestion[]>(questionsUrl);
        pool = loadedQuestions;
      } catch {
        if (body) {
          body.innerHTML = `<div style="padding:10px;border:1px solid var(--danger);color:var(--danger);">Nie udało się pobrać pytań. <button class="btn small" type="button" id="ds-retry-load">Spróbuj ponownie</button></div>`;
          document.getElementById("ds-retry-load")?.addEventListener("click", () => void startSession(nextMode, modSlug, custom));
        }
        return;
      }
    }
    const mastery = readJson<MasteryMap>("tpg:mastery", {});
    if (custom?.length) queue = custom.map((q) => prepareQ(q));
    else if (nextMode === "exam") queue = shuffleOptions(pool, 0).options.slice(0, Math.min(examCount, pool.length)).map((q) => prepareQ(q));
    else queue = selectDrillBatch(pool, mastery, Date.now(), 8, modSlug).map((q) => prepareQ(q));
    if (!queue.length) return;
    mode = nextMode; idx = 0; answered = false; streak = 0; correctFirst = 0;
    initialTotal = queue.length; wrongMods = {}; wrongQs = [];
    beforeDone = refreshStats().mastered;
    startMs = Date.now();
    clearInterval(tickId);
    tickId = window.setInterval(() => { if (timerEl) timerEl.textContent = fmtTime(Math.floor((Date.now() - startMs) / 1000)); }, 1000);
    if (timerEl) timerEl.textContent = "00:00";
    if (dash) dash.hidden = true;
    if (mods) mods.hidden = true;
    if (sum) sum.hidden = true;
    if (sess) sess.hidden = false;
    if (modeEl) modeEl.textContent = mode === "exam" ? "PRÓBNE ZALICZENIE" : "TRENING";
    trackEvent("drill_start", { subject: subjectSlug, mode });
    renderQ();
  }

  function finishSession() {
    clearInterval(tickId);
    const elapsed = Math.floor((Date.now() - startMs) / 1000);
    const after = refreshStats();
    const acc = Math.round((correctFirst / Math.max(1, initialTotal)) * 100);
    const grade = computePgGrade(correctFirst, initialTotal);
    trackEvent("drill_finish", { subject: subjectSlug, mode, acc });
    audio.play(523, 0.14);
    window.setTimeout(() => audio.play(659, 0.14), 100);
    window.setTimeout(() => audio.play(784, 0.24), 200);
    if (sess) sess.hidden = true;
    if (!sum) return;
    const weak = Object.values(wrongMods).sort((a, b) => b.c - a.c)[0];
    const weakHtml = weak
      ? `<div style="margin:12px 0;padding:10px;border:1px solid var(--warn);"><strong>Do poprawy:</strong> ${weak.title} (${weak.c} bł.)<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"><a class="btn small" href="/s1/${subjectSlug}/${weak.slug}">Ściąga</a>${weak.report ? `<a class="btn small" href="${weak.report}">Wizualizacja ↗</a>` : ""}</div></div>`
      : "";
    const fourth = mode === "exam"
      ? `<div><div class="row-meta mono">OCENA PG</div><strong style="font-size:1.35rem;color:${acc >= passThreshold ? "var(--ok)" : "var(--danger)"};">${grade}</strong></div>`
      : `<div><div class="row-meta mono">NOWO OPANOWANE</div><strong style="font-size:1.35rem;">+${Math.max(0, after.mastered - beforeDone)}</strong></div>`;
    sum.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:14px;padding:12px;border:1px solid var(--line);background:var(--soft);"><div><div class="row-meta mono">TRAFNOŚĆ</div><strong style="font-size:1.35rem;">${acc}%</strong></div><div><div class="row-meta mono">CZAS</div><strong style="font-size:1.35rem;">${fmtTime(elapsed)}</strong></div>${fourth}<div><div class="row-meta mono">GOTOWOŚĆ</div><strong style="font-size:1.35rem;">${after.percent}%</strong></div></div>${weakHtml}<div style="display:flex;gap:8px;flex-wrap:wrap;">${wrongQs.length ? `<button class="btn primary" id="sum-retry-wrong" type="button">TRENUJ BŁĘDY (${wrongQs.length})</button>` : ""}<button class="btn ${wrongQs.length ? "" : "primary"}" id="sum-next" type="button">KOLEJNE 8 PYTAŃ</button><button class="btn" id="sum-back" type="button">Wróć do przedmiotu</button></div>`;
    sum.hidden = false;
    document.getElementById("sum-next")?.addEventListener("click", () => void startSession("drill"));
    document.getElementById("sum-retry-wrong")?.addEventListener("click", () => void startSession("drill", undefined, wrongQs));
    document.getElementById("sum-back")?.addEventListener("click", closeSession);
  }

  function pick(optIdx: number) {
    if (answered || idx >= queue.length || !body) return;
    answered = true;
    const q = queue[idx]!;
    const ok = optIdx === q.correctIndex;
    const mastery = readJson<MasteryMap>("tpg:mastery", {});
    mastery[q.qid] = applyAnswer(mastery[q.qid], ok, Date.now(), daysUntilExam, mode === "exam");
    saveJson("tpg:mastery", mastery);

    if (ok) {
      streak += 1;
      if (!q._retried) correctFirst += 1;
      audio.play(520 + Math.min(streak, 6) * 45, 0.11);
      try { navigator.vibrate?.(15); } catch { /* noop */ }
    } else {
      streak = 0;
      const wm = (wrongMods[q.moduleSlug] ||= { slug: q.moduleSlug, title: q.moduleTitle, report: q.reportHref, c: 0 });
      wm.c += 1;
      if (!wrongQs.some((w) => w.qid === q.qid)) wrongQs.push(q);
      if (mode === "drill" && !q._retried) {
        queue = requeueWrong(queue, idx, 3);
        queue[Math.min(queue.length - 1, idx + 4)] = prepareQ(q, true);
      }
      audio.play(175, 0.18, "sawtooth", 0.06);
      try { navigator.vibrate?.([30, 20, 30]); } catch { /* noop */ }
    }
    if (streakEl) {
      streakEl.hidden = streak < 2;
      streakEl.textContent = `SERIA ${streak}`;
      streakEl.style.borderColor = streak >= 5 ? "var(--ok)" : "var(--accent)";
      streakEl.style.color = streak >= 5 ? "var(--ok)" : "var(--accent)";
    }
    body.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b, bi) => {
      b.disabled = true;
      if (bi === q.correctIndex && (mode === "drill" || ok)) b.style.borderColor = "var(--ok)";
      if (bi === optIdx && !ok) b.style.borderColor = "var(--danger)";
    });
    const fb = document.getElementById("ds-fb");
    if (fb) {
      const note = mode === "drill" ? `<div style="margin-top:6px;">${q.explanationHtml}</div>` : "";
      const rq = mode === "drill" && !ok && !q._retried ? `<div class="row-meta mono" style="margin-top:6px;color:var(--warn);">To pytanie wróci za 3 ruchy</div>` : "";
      fb.innerHTML = `<div style="padding:10px;border:1px solid ${ok ? "var(--ok)" : "var(--danger)"};margin-bottom:10px;"><strong>${ok ? "Dobrze ✓" : "Błąd ✗"}</strong>${note}${rq}</div><button class="btn primary" id="ds-next" type="button" style="min-height:44px;width:100%;justify-content:center;text-align:center;">${idx + 1 < queue.length ? "Następne pytanie →" : "Zobacz wynik →"}</button>`;
      document.getElementById("ds-next")?.addEventListener("click", () => { idx += 1; renderQ(); });
    }
  }

  function renderQ() {
    answered = false;
    if (idx >= queue.length) { finishSession(); return; }
    const q = queue[idx]!;
    if (progEl) progEl.textContent = `${idx + 1} / ${queue.length}`;
    if (barEl) barEl.style.width = `${Math.round((idx / queue.length) * 100)}%`;
    if (!body) return;
    body.innerHTML = `<div class="row-meta mono" style="margin-bottom:6px;">${q.moduleTitle}${q._retried ? " (POWTÓRKA BŁĘDU)" : ""}</div><div style="margin-bottom:12px;font-weight:650;font-size:1.02rem;overflow-x:auto;">${q.promptHtml}</div><div style="display:flex;flex-direction:column;gap:8px;">${q.optionsHtml.map((o, i) => `<button class="btn" style="justify-content:flex-start;align-items:flex-start;text-align:left;gap:10px;min-height:46px;" data-opt="${i}" type="button"><span class="mono muted" style="flex-shrink:0;white-space:nowrap;">[${i + 1}]</span><span style="min-width:0;flex:1;overflow-x:auto;">${o}</span></button>`).join("")}</div><div id="ds-fb" aria-live="polite" style="margin-top:12px;"></div>`;
    body.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((btn) => btn.addEventListener("click", () => pick(Number(btn.dataset.opt))));
  }

  document.getElementById("start-drill-btn")?.addEventListener("click", () => void startSession("drill"));
  document.getElementById("start-exam-btn")?.addEventListener("click", () => void startSession("exam"));
  document.getElementById("ds-quit")?.addEventListener("click", closeSession);
  root.querySelectorAll<HTMLButtonElement>("[data-train-mod]").forEach((b) => b.addEventListener("click", () => void startSession("drill", b.dataset.trainMod)));
  root.querySelectorAll<HTMLButtonElement>("[data-mod-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.modFilter;
      root.querySelectorAll("[data-mod-filter]").forEach((b) => b.classList.toggle("active", b === btn));
      root.querySelectorAll<HTMLElement>("#drill-mod-list li").forEach((li) => { li.style.display = f === "all" || li.dataset.modTier === f ? "" : "none"; });
    });
  });
  document.addEventListener("keydown", (e) => {
    if (sess?.hidden || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName || "")) return;
    if (["1", "2", "3", "4"].includes(e.key) && !answered) pick(Number(e.key) - 1);
    else if (e.key === "Enter" && answered) { e.preventDefault(); document.getElementById("ds-next")?.click(); }
  });
  refreshStats();
}
