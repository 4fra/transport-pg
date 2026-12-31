import { registerMediaSession, updateMediaPosition } from "./_audioMediaSession.js";
import {
  AUDIO_AUTO_NEXT_KEY,
  AUDIO_POS_KEY,
  AUDIO_RATE_KEY,
  LAST_VISITED_KEY,
} from "./_storageKeys.js";
import {
  clampSeekTime,
  isTrackDone,
  parseSavedRate,
} from "./audioPlayerHelpers.js";

interface SavedPos {
  t: number;
  dur?: number;
  done?: boolean;
}

type PosMap = Record<string, SavedPos>;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked in private contexts.
  }
}

function readPositions(): PosMap {
  return readJson<PosMap>(AUDIO_POS_KEY, {});
}

function writePosition(src: string, entry: SavedPos): void {
  const map = readPositions();
  map[src] = entry;
  writeStorage(AUDIO_POS_KEY, JSON.stringify(map));
  window.dispatchEvent(new CustomEvent("tpg:audio-progress"));
}

export function countDoneAudio(srcs: string[]): number {
  const map = readPositions();
  let done = 0;
  for (const s of srcs) {
    if (map[s]?.done) done += 1;
  }
  return done;
}

function syncAudioHeadings(): void {
  for (const el of document.querySelectorAll<HTMLElement>("[data-audio-heading-srcs]")) {
    try {
      const srcs = JSON.parse(el.dataset.audioHeadingSrcs || "[]") as string[];
      if (!Array.isArray(srcs) || !srcs.length) continue;
      const done = countDoneAudio(srcs);
      el.textContent = done > 0 ? `Podcasty (${done}/${srcs.length})` : `Podcasty (${srcs.length})`;
    } catch {
      // Ignore malformed heading metadata.
    }
  }
}

let audioGlobalBound = false;
function ensureAudioGlobalListeners(): void {
  if (audioGlobalBound) return;
  audioGlobalBound = true;
  window.addEventListener("tpg:audio-progress", syncAudioHeadings);
  window.addEventListener("tpg:sync-applied", () => {
    const map = readPositions();
    for (const root of document.querySelectorAll<HTMLElement>("[data-audio-player]")) {
      const src = root.querySelector<HTMLAudioElement>("[data-audio-el]")?.getAttribute("src") || "";
      updateStatusBadge(root.querySelector<HTMLElement>("[data-audio-status]"), map[src]);
    }
    syncAudioHeadings();
  });
}

function updateStatusBadge(el: HTMLElement | null, entry: SavedPos | undefined): void {
  if (!el) return;
  if (entry?.done) {
    el.hidden = false;
    el.textContent = "Odsłuchane";
    el.style.borderColor = "var(--ok)";
    el.style.color = "var(--ok)";
    return;
  }
  el.hidden = true;
  el.textContent = "";
  el.style.borderColor = "";
  el.style.color = "";
}

function syncAllRates(rate: number): void {
  for (const box of document.querySelectorAll<HTMLElement>("[data-audio-player]")) {
    const audio = box.querySelector<HTMLAudioElement>("[data-audio-el]");
    if (audio) audio.playbackRate = rate;
    for (const btn of box.querySelectorAll<HTMLButtonElement>("[data-rate]")) {
      const btnRate = Number(btn.dataset.rate || 1);
      btn.classList.toggle("active", btnRate === rate);
      btn.setAttribute("aria-pressed", btnRate === rate ? "true" : "false");
    }
  }
}

function initAutoNextToggle(): void {
  const autoNext = document.getElementById("audio-auto-next") as HTMLInputElement | null;
  if (!autoNext || autoNext.dataset.init === "1") return;
  autoNext.dataset.init = "1";
  try {
    const saved = localStorage.getItem(AUDIO_AUTO_NEXT_KEY);
    if (saved === "0") autoNext.checked = false;
    else if (saved === "1") autoNext.checked = true;
  } catch {
    // Default checked state remains.
  }
  autoNext.addEventListener("change", () => {
    writeStorage(AUDIO_AUTO_NEXT_KEY, autoNext.checked ? "1" : "0");
  });
}

export function initAudioPlayers(): void {
  initAutoNextToggle();
  ensureAudioGlobalListeners();
  syncAudioHeadings();
  let savedRate = 1;
  try {
    savedRate = parseSavedRate(localStorage.getItem(AUDIO_RATE_KEY));
  } catch {
    savedRate = 1;
  }

  const players = Array.from(document.querySelectorAll<HTMLElement>("[data-audio-player]"));
  const positions = readPositions();

  for (const root of players) {
    if (root.dataset.audioInit === "1") continue;
    root.dataset.audioInit = "1";

    const audio = root.querySelector<HTMLAudioElement>("[data-audio-el]");
    if (!audio) continue;

    const src = audio.getAttribute("src") || "";
    const title = root.dataset.audioTitle || "Podcast";
    const subjectTitle = root.dataset.audioSubject || "";
    const trackId = root.id || "";
    const statusEl = root.querySelector<HTMLElement>("[data-audio-status]");
    let tracked = false;
    let restored = false;
    let lastSavedAt = 0;

    updateStatusBadge(statusEl, positions[src]);
    audio.playbackRate = savedRate;

    const restorePosition = (): void => {
      if (restored) return;
      restored = true;
      const saved = readPositions()[src];
      if (!saved || saved.done || saved.t < 5) return;
      if (Number.isFinite(audio.duration) && audio.duration > 2) {
        audio.currentTime = Math.min(saved.t, audio.duration - 2);
      } else {
        audio.currentTime = saved.t;
      }
    };

    const persistCurrent = (forceDone = false): void => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : undefined;
      const done = forceDone || (dur ? isTrackDone(audio.currentTime, dur) : false);
      const entry: SavedPos = done ? { t: 0, dur, done: true } : { t: Math.floor(audio.currentTime || 0), dur, done: false };
      writePosition(src, entry);
      updateStatusBadge(statusEl, entry);
    };

    audio.addEventListener("loadedmetadata", restorePosition);
    const savedPos = positions[src];
    if (savedPos && !savedPos.done && savedPos.t >= 5) {
      audio.preload = "metadata";
      if (audio.readyState >= 1) restorePosition();
      else audio.load();
    }
    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-rate]")) {
      btn.addEventListener("click", () => {
        const nextRate = parseSavedRate(btn.dataset.rate || "1");
        writeStorage(AUDIO_RATE_KEY, String(nextRate));
        syncAllRates(nextRate);
        updateMediaPosition(audio);
      });
    }
    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-seek]")) {
      btn.addEventListener("click", () => {
        const delta = Number(btn.dataset.seek || 0);
        audio.currentTime = clampSeekTime(audio.currentTime, delta, audio.duration);
        persistCurrent(false);
        updateMediaPosition(audio);
      });
    }

    audio.addEventListener("play", () => {
      if (audio.readyState >= 1) restorePosition();
      for (const other of document.querySelectorAll<HTMLAudioElement>("[data-audio-el]")) {
        if (other !== audio && !other.paused) other.pause();
      }
      audio.playbackRate = parseSavedRate(String(audio.playbackRate));
      registerMediaSession(audio, title, subjectTitle);
      if (!tracked) {
        tracked = true;
        const win = window as Window & { umami?: { track?: (name: string, data?: Record<string, string>) => void } };
        win.umami?.track?.("podcast_play", { src });
      }
      writeStorage(
        LAST_VISITED_KEY,
        JSON.stringify({
          kind: "podcast",
          href: trackId ? `/podcasty#${trackId}` : "/podcasty",
          title,
          context: subjectTitle || "Podcast",
          ts: Date.now(),
        }),
      );
    });

    audio.addEventListener("timeupdate", () => {
      const now = Date.now();
      if (now - lastSavedAt >= 5000) {
        lastSavedAt = now;
        persistCurrent(false);
      }
      updateMediaPosition(audio);
    });

    audio.addEventListener("pause", () => {
      if (!audio.ended) persistCurrent(false);
      if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
    });

    audio.addEventListener("ended", () => {
      persistCurrent(true);
      const autoNext = document.getElementById("audio-auto-next") as HTMLInputElement | null;
      if (!autoNext?.checked) return;
      const idx = players.indexOf(root);
      const nextRoot = idx >= 0 ? players[idx + 1] : undefined;
      if (!nextRoot) return;
      if (nextRoot instanceof HTMLDetailsElement) nextRoot.open = true;
      const nextAudio = nextRoot.querySelector<HTMLAudioElement>("[data-audio-el]");
      if (nextAudio) {
        nextRoot.scrollIntoView({ behavior: "smooth", block: "nearest" });
        void nextAudio.play().catch(() => {});
      }
    });
  }

  syncAllRates(savedRate);
}
