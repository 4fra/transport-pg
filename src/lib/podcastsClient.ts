import { registerMediaSession, updateMediaPosition } from "./_audioMediaSession.js";
import { attachPodcastScrub, createPodIcon } from "./_podcastScrub.js";
import { AUDIO_AUTO_NEXT_KEY, AUDIO_POS_KEY, AUDIO_RATE_KEY, LAST_VISITED_KEY } from "./_storageKeys.js";
import { clampSeekTime, formatTimeMMSS, isTrackDone, parseSavedRate } from "./audioPlayerHelpers.js";

interface SavedPos { t: number; dur?: number; done?: boolean; }
interface PodTrack {
  id: string;
  src: string;
  title: string;
  subjectSlug: string;
  subjectTitle: string;
  durationMin: number;
  el: HTMLElement;
}

const RATES = [1, 1.25, 1.5, 2] as const;

function readJson<T>(key: string, fb: T): T {
  try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : fb; } catch { return fb; }
}
function writeLs(key: string, val: string) {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
}
function formatRate(rate: number): string {
  return Number.isInteger(rate) ? `${rate}.0x` : `${rate}x`;
}

export function initPodcastsPage(): void {
  const audio = document.getElementById("pod-audio") as HTMLAudioElement | null;
  const bar = document.getElementById("pod-filters");
  const totalEl = document.getElementById("pod-progress-total");
  const autoNextCb = document.getElementById("audio-auto-next") as HTMLInputElement | null;
  const unheardCb = document.getElementById("pod-only-unheard") as HTMLInputElement | null;
  const emptyEl = document.getElementById("pod-empty");
  const dockTitle = document.getElementById("pod-dock-title");
  const dockSub = document.getElementById("pod-dock-sub");
  const dockTime = document.getElementById("pod-dock-time");
  const dockPlay = document.getElementById("pod-dock-play");
  const dockPrev = document.getElementById("pod-dock-back");
  const dockFwd = document.getElementById("pod-dock-fwd");
  const dockNext = document.getElementById("pod-dock-next");
  const dockRate = document.getElementById("pod-dock-rate");
  const dockDl = document.getElementById("pod-dock-dl") as HTMLAnchorElement | null;
  const scrubBar = document.getElementById("pod-scrub");
  const scrubFill = document.getElementById("pod-scrub-fill");
  const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-pod-item]"));
  if (!audio || !rows.length) return;

  document.body.classList.add("has-pod-dock");
  const tracks: PodTrack[] = rows.map((el) => ({
    id: el.id,
    src: el.dataset.podSrc || "",
    title: el.dataset.podTitle || "Podcast",
    subjectSlug: el.dataset.podItem || "",
    subjectTitle: el.dataset.podSubjTitle || "",
    durationMin: Number(el.dataset.podDurMin || 0),
    el,
  }));

  let activeSlug = "all";
  let activeIdx = 0;
  let pendingRestore = false;
  let lastSavedAt = 0;
  let currentRate = parseSavedRate(localStorage.getItem(AUDIO_RATE_KEY));

  try {
    const savedAuto = localStorage.getItem(AUDIO_AUTO_NEXT_KEY);
    if (autoNextCb) autoNextCb.checked = savedAuto !== "0";
  } catch { /* default checked */ }

  const readPos = () => readJson<Record<string, SavedPos>>(AUDIO_POS_KEY, {});
  const writePos = (src: string, entry: SavedPos) => {
    const map = readPos(); map[src] = entry;
    writeLs(AUDIO_POS_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("tpg:audio-progress"));
  };
  const setBtnIcon = (btn: Element | null, kind: Parameters<typeof createPodIcon>[0], size = 15) => {
    if (!btn) return;
    btn.textContent = "";
    btn.appendChild(createPodIcon(kind, size));
  };
  const updateDockTime = (cur: number, dur: number) => {
    if (!dockTime) return;
    dockTime.textContent = `${formatTimeMMSS(cur)} / ${dur > 0 ? formatTimeMMSS(dur) : "--:--"}`;
  };

  const scrub = attachPodcastScrub({
    bar: scrubBar,
    fill: scrubFill,
    audio,
    onScrubTime: (t, d) => updateDockTime(t, d),
    onCommit: () => { persistCurrent(false); updateMediaPosition(audio); },
  });

  function refreshUi() {
    const map = readPos();
    const onlyUnheard = Boolean(unheardCb?.checked);
    let visible = 0;

    bar?.querySelectorAll<HTMLButtonElement>("[data-pod-subj]").forEach((btn) => {
      const slug = btn.dataset.podSubj || "all";
      const label = btn.dataset.podLabel || "";
      let srcs: string[] = [];
      try { srcs = JSON.parse(btn.dataset.podSrcs || "[]"); } catch { /* ignore */ }
      const done = srcs.filter((s) => Boolean(map[s]?.done)).length;
      const isAct = slug === activeSlug;
      btn.classList.toggle("active", isAct);
      btn.textContent = `${label} (${done}/${srcs.length})`;
      btn.style.borderColor = !isAct && srcs.length > 0 && done >= srcs.length ? "var(--ok)" : "";
      if (slug === "all" && totalEl) {
        totalEl.textContent = `${done}/${srcs.length}`;
        totalEl.style.color = srcs.length > 0 && done >= srcs.length ? "var(--ok)" : "";
      }
    });

    tracks.forEach((tr, i) => {
      const st = map[tr.src];
      const isAct = i === activeIdx;
      const isPlaying = isAct && !audio!.paused && !audio!.ended;
      const isDone = Boolean(st?.done);
      tr.el.classList.toggle("is-active", isAct);
      tr.el.classList.toggle("is-done", isDone);
      setBtnIcon(tr.el.querySelector(".pod-play-btn"), isPlaying ? "pause" : isDone ? "check" : "play", 15);

      const stateEl = tr.el.querySelector<HTMLElement>(".pod-row-state");
      const fillEl = tr.el.querySelector<HTMLElement>(".pod-row-prog > i");
      if (isDone) {
        if (stateEl) stateEl.textContent = "Odsłuchane";
        if (fillEl) fillEl.style.width = "100%";
      } else if (st && st.t >= 5) {
        const durSec = st.dur || (tr.durationMin ? tr.durationMin * 60 : 0);
        if (stateEl) stateEl.textContent = durSec > 0 ? `${formatTimeMMSS(st.t)} / ${formatTimeMMSS(durSec)}` : formatTimeMMSS(st.t);
        if (fillEl) fillEl.style.width = durSec > 0 ? `${Math.min(100, (st.t / durSec) * 100)}%` : "0%";
      } else {
        if (stateEl) stateEl.textContent = "";
        if (fillEl) fillEl.style.width = "0%";
      }

      const show = (activeSlug === "all" || tr.subjectSlug === activeSlug) && (!onlyUnheard || !isDone);
      tr.el.hidden = !show;
      if (show) visible += 1;
    });

    if (emptyEl) emptyEl.hidden = visible > 0;
    const playingNow = !audio!.paused && !audio!.ended;
    setBtnIcon(dockPlay, playingNow ? "pause" : "play", 16);
    dockPlay?.setAttribute("aria-label", playingNow ? "Pauza" : "Odtwórz");
    if (dockRate) dockRate.textContent = formatRate(currentRate);
  }

  function persistCurrent(forceDone = false) {
    const tr = tracks[activeIdx];
    if (!tr || !audio!.getAttribute("src")) return;
    const dur = Number.isFinite(audio!.duration) ? audio!.duration : undefined;
    const done = forceDone || (dur ? isTrackDone(audio!.currentTime, dur) : false);
    const entry: SavedPos = done ? { t: 0, dur, done: true } : { t: Math.floor(audio!.currentTime || 0), dur, done: false };
    writePos(tr.src, entry);
  }

  function selectTrack(idx: number, autoPlay: boolean) {
    const tr = tracks[idx];
    if (!tr) return;
    activeIdx = idx;
    if (dockTitle) dockTitle.textContent = tr.title;
    if (dockSub) dockSub.textContent = tr.subjectTitle;
    if (dockDl) dockDl.href = tr.src;
    if (audio!.getAttribute("src") !== tr.src) {
      audio!.setAttribute("src", tr.src);
      pendingRestore = true;
      const saved = readPos()[tr.src];
      const durEst = saved?.dur || (tr.durationMin ? tr.durationMin * 60 : 0);
      const tEst = saved && !saved.done && saved.t >= 5 ? saved.t : 0;
      updateDockTime(tEst, durEst);
      if (scrubFill) scrubFill.style.width = durEst > 0 ? `${Math.min(100, (tEst / durEst) * 100)}%` : "0%";
    }
    audio!.playbackRate = currentRate;
    if (autoPlay) void audio!.play().catch(() => {});
    refreshUi();
  }

  const nextVisibleIdx = (dir: 1 | -1) => {
    for (let step = 1; step <= tracks.length; step += 1) {
      const cand = (activeIdx + step * dir + tracks.length) % tracks.length;
      if (!tracks[cand]?.el.hidden) return cand;
    }
    return -1;
  };
  const togglePlay = () => {
    if (!audio!.getAttribute("src")) selectTrack(activeIdx, true);
    else if (audio!.paused) void audio!.play().catch(() => {});
    else audio!.pause();
  };

  audio.addEventListener("loadedmetadata", () => {
    if (!pendingRestore) return;
    pendingRestore = false;
    const tr = tracks[activeIdx];
    const saved = tr ? readPos()[tr.src] : undefined;
    if (saved && !saved.done && saved.t >= 5 && Number.isFinite(audio.duration) && audio.duration > 2) {
      audio.currentTime = Math.min(saved.t, audio.duration - 2);
    }
    updateDockTime(audio.currentTime || 0, audio.duration || 0);
  });
  audio.addEventListener("play", () => {
    const tr = tracks[activeIdx];
    audio.playbackRate = currentRate;
    if (tr) {
      registerMediaSession(audio, tr.title, tr.subjectTitle);
      try {
        navigator.mediaSession?.setActionHandler("nexttrack", () => { const n = nextVisibleIdx(1); if (n >= 0) selectTrack(n, true); });
        navigator.mediaSession?.setActionHandler("previoustrack", () => { const p = nextVisibleIdx(-1); if (p >= 0) selectTrack(p, true); });
      } catch { /* optional */ }
      writeLs(LAST_VISITED_KEY, JSON.stringify({ kind: "podcast", href: tr.id ? `/podcasty#${tr.id}` : "/podcasty", title: tr.title, context: tr.subjectTitle || "Podcast", ts: Date.now() }));
    }
    refreshUi();
  });
  audio.addEventListener("pause", () => {
    if (!audio.ended) persistCurrent(false);
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
    refreshUi();
  });
  audio.addEventListener("timeupdate", () => {
    if (!scrub.isScrubbing() && Number.isFinite(audio.duration) && audio.duration > 0) {
      const pct = Math.min(100, (audio.currentTime / audio.duration) * 100);
      if (scrubFill) scrubFill.style.width = `${pct}%`;
      updateDockTime(audio.currentTime, audio.duration);
    }
    const now = Date.now();
    if (now - lastSavedAt >= 5000) { lastSavedAt = now; persistCurrent(false); }
    updateMediaPosition(audio);
  });
  audio.addEventListener("ended", () => {
    persistCurrent(true);
    if (autoNextCb?.checked) {
      const n = nextVisibleIdx(1);
      if (n >= 0 && n !== activeIdx) { selectTrack(n, true); return; }
    }
    refreshUi();
  });

  rows.forEach((el, i) => {
    el.addEventListener("click", (e) => {
      if ((e.target as Element | null)?.closest("a")) return;
      if (i === activeIdx && audio.getAttribute("src")) togglePlay();
      else selectTrack(i, true);
    });
  });
  dockPlay?.addEventListener("click", togglePlay);
  dockPrev?.addEventListener("click", () => { audio.currentTime = clampSeekTime(audio.currentTime, -15, audio.duration); persistCurrent(false); updateDockTime(audio.currentTime, audio.duration || 0); });
  dockFwd?.addEventListener("click", () => { audio.currentTime = clampSeekTime(audio.currentTime, 15, audio.duration); persistCurrent(false); updateDockTime(audio.currentTime, audio.duration || 0); });
  dockNext?.addEventListener("click", () => { const n = nextVisibleIdx(1); if (n >= 0) selectTrack(n, true); });
  dockRate?.addEventListener("click", () => {
    const idx = RATES.indexOf(currentRate as (typeof RATES)[number]);
    currentRate = RATES[(idx + 1) % RATES.length] ?? 1;
    audio.playbackRate = currentRate;
    writeLs(AUDIO_RATE_KEY, String(currentRate));
    if (dockRate) dockRate.textContent = formatRate(currentRate);
    updateMediaPosition(audio);
  });
  bar?.querySelectorAll<HTMLButtonElement>("[data-pod-subj]").forEach((btn) => {
    btn.addEventListener("click", () => { activeSlug = btn.dataset.podSubj || "all"; refreshUi(); });
  });
  autoNextCb?.addEventListener("change", () => writeLs(AUDIO_AUTO_NEXT_KEY, autoNextCb.checked ? "1" : "0"));
  unheardCb?.addEventListener("change", refreshUi);
  window.addEventListener("tpg:audio-progress", refreshUi);
  window.addEventListener("tpg:sync-applied", refreshUi);
  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName || "";
    if (["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(tag)) return;
    if (e.key === " ") { e.preventDefault(); togglePlay(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); audio.currentTime = clampSeekTime(audio.currentTime, -15, audio.duration); }
    else if (e.key === "ArrowRight") { e.preventDefault(); audio.currentTime = clampSeekTime(audio.currentTime, 15, audio.duration); }
  });

  setBtnIcon(dockNext, "next", 15);
  const hashId = location.hash.replace(/^#/, "");
  const hashIdx = hashId ? tracks.findIndex((t) => t.id === hashId) : -1;
  const map = readPos();
  const resumeIdx = tracks.findIndex((t) => { const s = map[t.src]; return Boolean(s && !s.done && s.t >= 5); });
  const initialIdx = hashIdx >= 0 ? hashIdx : resumeIdx >= 0 ? resumeIdx : 0;
  selectTrack(initialIdx, false);
  if (hashIdx >= 0) tracks[hashIdx]?.el.scrollIntoView({ behavior: "smooth", block: "center" });
}
