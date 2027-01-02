import type { ShortItem } from "../schemas/content.js";

export interface AttachShortQuizOptions {
  wrap: HTMLElement;
  video: HTMLVideoElement;
  short: ShortItem;
  getStreak: () => number;
  onAnswer: (short: ShortItem, ok: boolean) => void;
}

export interface ShortQuizController {
  triggerKey: (key: "A" | "B") => boolean;
}

export function attachShortQuiz(opts: AttachShortQuizOptions): ShortQuizController | null {
  const quiz = opts.short.quiz;
  if (!quiz) return null;

  const dock = document.createElement("div");
  dock.className = "short-quiz-dock";
  dock.dataset.quizDock = opts.short.id;
  dock.hidden = true;
  dock.setAttribute("role", "group");
  dock.setAttribute("aria-label", "Mikro-quiz");

  const stop = (e: Event) => e.stopPropagation();
  dock.addEventListener("pointerdown", stop);
  dock.addEventListener("pointerup", stop);
  dock.addEventListener("click", stop);
  dock.addEventListener("dblclick", stop);

  const head = document.createElement("div");
  head.className = "sq-head";
  const statusEl = document.createElement("span");
  const streakEl = document.createElement("span");
  streakEl.className = "sq-streak";
  head.append(statusEl, streakEl);

  const grid = document.createElement("div");
  grid.className = "sq-opts";

  const makeBtn = (key: "A" | "B", label: string) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sq-btn";
    btn.dataset.quizOpt = key;
    const kEl = document.createElement("span");
    kEl.className = "sq-key";
    kEl.textContent = key;
    const txtEl = document.createElement("span");
    txtEl.textContent = label;
    btn.append(kEl, txtEl);
    return btn;
  };

  const btnA = makeBtn("A", quiz.optA);
  const btnB = makeBtn("B", quiz.optB);
  grid.append(btnA, btnB);
  dock.append(head, grid);
  opts.wrap.appendChild(dock);

  let answered: "A" | "B" | null = null;
  let answeredAt = -1;

  const setStreakLabel = () => {
    const s = opts.getStreak();
    streakEl.textContent = s > 0 ? `SERIA ${s}` : "";
  };

  const resetVisuals = () => {
    answered = null;
    answeredAt = -1;
    head.className = "sq-head";
    [btnA, btnB].forEach((b) => {
      b.className = "sq-btn";
      b.disabled = false;
    });
    setStreakLabel();
  };

  const pick = (key: "A" | "B"): boolean => {
    if (dock.hidden || answered !== null) return false;
    answered = key;
    answeredAt = opts.video.currentTime || quiz.t0;
    const ok = key === quiz.correct;
    btnA.disabled = true;
    btnB.disabled = true;
    const chosen = key === "A" ? btnA : btnB;
    const other = key === "A" ? btnB : btnA;
    if (ok) {
      chosen.classList.add("is-ok");
      other.classList.add("is-dim");
      head.className = "sq-head is-ok";
      statusEl.textContent = "TRAFIONE";
    } else {
      chosen.classList.add("is-bad");
      other.classList.add("is-ok");
      head.className = "sq-head is-bad";
      statusEl.textContent = `POPRAWNA [${quiz.correct}] / DO POWTÓRKI`;
    }
    opts.onAnswer(opts.short, ok);
    setStreakLabel();
    return true;
  };

  btnA.addEventListener("click", (e) => { e.stopPropagation(); pick("A"); });
  btnB.addEventListener("click", (e) => { e.stopPropagation(); pick("B"); });

  const sync = () => {
    const t = opts.video.currentTime || 0;
    if (t < quiz.t0 - 0.35) {
      if (answered !== null) resetVisuals();
      dock.hidden = true;
      return;
    }
    const maxEnd = answered !== null ? Math.max(quiz.t1 + 1.8, answeredAt + 2.4) : quiz.t1 + 1.8;
    const visible = t >= quiz.t0 - 0.15 && t <= maxEnd;
    dock.hidden = !visible;
    if (!visible) return;
    if (answered !== null) {
      setStreakLabel();
      return;
    }
    setStreakLabel();
    if (t < quiz.revealAt) {
      head.className = "sq-head";
      statusEl.textContent = `TEST ${Math.max(0, quiz.revealAt - t).toFixed(1)}s`;
      btnA.className = "sq-btn";
      btnB.className = "sq-btn";
    } else {
      head.className = "sq-head is-reveal";
      statusEl.textContent = `ODPOWIEDŹ [${quiz.correct}]`;
      const okBtn = quiz.correct === "A" ? btnA : btnB;
      const otherBtn = quiz.correct === "A" ? btnB : btnA;
      okBtn.classList.add("is-ok");
      otherBtn.classList.add("is-dim");
    }
  };

  opts.video.addEventListener("timeupdate", sync);
  opts.video.addEventListener("seeked", sync);
  opts.video.addEventListener("ended", () => {
    resetVisuals();
    dock.hidden = true;
  });

  return { triggerKey: pick };
}
