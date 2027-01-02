import { emptyArenaState, type ArenaState } from "./arenaEngine.js";

export interface ClientProblem {
  pid: string;
  moduleSlug: string;
  moduleTitle: string;
  difficulty: 1 | 2 | 3;
  statementHtml: string;
  givenSymbolsHtml: string[];
  diagramSvg: string;
  formulasHtml: string[];
  strategy: { optionsHtml: string[]; correctIndex: number; whyHtml: string } | null;
  hintsHtml: string[];
  stepsHtml: string[];
  answerHtml: string;
  sanityCheckHtml: string;
}

export const DIFF_LABEL: Record<1 | 2 | 3, string> = {
  1: "ROZGRZEWKA 90S",
  2: "STANDARD 4 MIN",
  3: "BOSS 7 MIN",
};

export const DIFF_CLASS: Record<1 | 2 | 3, string> = {
  1: "badge-zaliczenie",
  2: "badge-kolokwium",
  3: "badge-egzamin",
};

export function formatProblemHtml(html: string): string {
  const parts = html.split(/<br>(?=<strong>[a-c]\)<\/strong>)/);
  return parts
    .map((part, i) => `<div class="problem-prose${i > 0 ? " problem-subpart" : ""}">${part}</div>`)
    .join("");
}

export function todayWarsaw(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function readArenaState(key: string, defaultMuted: string[] = []): ArenaState {
  const fallback = (): ArenaState => ({ ...emptyArenaState(), mutedModules: [...defaultMuted] });
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    const parsed = JSON.parse(raw) as Partial<ArenaState>;
    const mutedModules = Array.isArray(parsed.mutedModules) ? parsed.mutedModules : [...defaultMuted];
    return { ...emptyArenaState(), ...parsed, mutedModules };
  } catch {
    return fallback();
  }
}

export function saveArenaState(key: string, s: ArenaState): void {
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    (window as unknown as { __tpgWarnStorage?: () => void }).__tpgWarnStorage?.();
  }
}

export function createArenaTone() {
  let ctx: AudioContext | null = null;
  let on = localStorage.getItem("tpg:sound") !== "off";
  const play = (freq: number, dur: number, type: OscillatorType = "sine", vol = 0.07) => {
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
    } catch {}
  };
  return {
    play,
    isOn: () => on,
    toggle: () => { on = !on; localStorage.setItem("tpg:sound", on ? "on" : "off"); return on; },
  };
}
