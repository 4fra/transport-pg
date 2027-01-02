import type { ShortItem } from "../schemas/content.js";
import type { RadarEvent } from "../schemas/radar.js";
import { createShortsAudioController, type ShortsPrefs } from "./_shortsAudio.js";
import { createCommentsDrawer } from "./_shortsComments.js";
import { bindShortsLive } from "./_shortsLive.js";
import { renderOptsProgress, renderSubjectChips } from "./_shortsProgressUi.js";
import {
  emptyShortsQuizState,
  getShortQuizStats,
  recordShortQuizAnswer,
  type ShortsQuizState,
} from "./_shortsQuiz.js";
import { createShortSlide } from "./_shortsSlide.js";
import { defaultStat, getDeviceId, readJson, sendShortSignal, writeJson } from "./_shortsState.js";
import { buildOrderedShortSubjects, countWatchedBySubject } from "./_shortsSubjects.js";
import { SHORTS_PREFS_KEY, SHORTS_QUIZ_KEY, SHORTS_STATE_KEY } from "./_storageKeys.js";
import {
  buildFeed,
  emptyLocalState,
  recordWatchSignal,
  type FeedPick,
  type ShortCrowdStat,
  type ShortsLocalState,
} from "./shortsFeedEngine.js";

export function initShortsApp(shorts: ShortItem[], initialRadarEvents: RadarEvent[]) {
  const feedEl = document.getElementById("shorts-feed");
  const filtersEl = document.getElementById("shorts-filters");
  const subjTrigger = document.getElementById("shorts-subj-trigger");
  const optsBtn = document.getElementById("shorts-opts-btn");
  const optsPop = document.getElementById("shorts-opts-pop");
  const unwatchedBtn = document.getElementById("shorts-unwatched");
  const orderBtn = document.getElementById("shorts-order");
  const autoNextBtn = document.getElementById("shorts-autonext");
  const progTotalEl = document.getElementById("shorts-progress-total");
  const progListEl = document.getElementById("shorts-progress-list");
  const quizStatEl = document.getElementById("shorts-quiz-stat");
  if (!feedEl) return;

  const qs = new URLSearchParams(window.location.search);
  let radarEvents = initialRadarEvents;
  let orderedSubjects = buildOrderedShortSubjects(shorts, radarEvents, Date.now());
  let filterSubject = qs.get("subject") || "all";
  let startEp = qs.get("ep") || null;
  let onlyUnwatched = false;
  const prefs = readJson<ShortsPrefs>(SHORTS_PREFS_KEY, {
    muted: false,
    autoNext: false,
    order: "smart",
  });
  let localState: ShortsLocalState = readJson(SHORTS_STATE_KEY, emptyLocalState());
  let quizState: ShortsQuizState = readJson(SHORTS_QUIZ_KEY, emptyShortsQuizState());
  let crowdMap: Record<string, ShortCrowdStat> = {};
  let currentUserNick: string | null = null;
  let feed: FeedPick[] = [];
  let activeIdx = 0;
  let enteredAt = Date.now();
  const completedSet = new Set<string>();
  let observer: IntersectionObserver | null = null;

  const setCommentBadge = (shortId: string, count: number) => {
    const st = (crowdMap[shortId] ||= defaultStat());
    st.comments = Math.max(0, count);
    const badge = feedEl.querySelector(`[data-comment-count="${shortId}"]`);
    if (badge) badge.textContent = String(st.comments);
  };
  const drawer = createCommentsDrawer({
    getDeviceId,
    getUserNick: () => currentUserNick,
    onCountChange: (shortId, delta) => setCommentBadge(shortId, (crowdMap[shortId]?.comments ?? 0) + delta),
    onCountSet: setCommentBadge,
  });

  const audioCtrl = createShortsAudioController(feedEl, prefs, () => activeIdx);

  let activeSubjLabel = "Dla Ciebie";
  const updateTriggerLabel = (open: boolean) => {
    if (subjTrigger) subjTrigger.textContent = `${activeSubjLabel} ${open ? "▴" : "▾"}`;
  };
  const closeSubjMenu = () => {
    filtersEl?.classList.remove("is-open");
    subjTrigger?.setAttribute("aria-expanded", "false");
    subjTrigger?.classList.remove("active");
    updateTriggerLabel(false);
  };
  const selectSubject = (slug: string) => {
    filterSubject = slug;
    closeSubjMenu();
    if (optsPop) { optsPop.hidden = true; optsBtn?.classList.remove("active"); }
    renderFeed();
  };
  const renderProgress = () => {
    const counts = countWatchedBySubject(shorts, localState);
    renderOptsProgress(progTotalEl, progListEl, orderedSubjects, counts, filterSubject, selectSubject);
    if (quizStatEl) {
      const qsStats = getShortQuizStats(quizState);
      quizStatEl.textContent = qsStats.streak > 0
        ? `${qsStats.totalHits}/${qsStats.totalAttempts} (seria ${qsStats.streak})`
        : `${qsStats.totalHits}/${qsStats.totalAttempts}`;
    }
  };
  const syncToggleBtns = () => {
    if (unwatchedBtn) { unwatchedBtn.textContent = onlyUnwatched ? "WŁ" : "WYŁ"; unwatchedBtn.classList.toggle("active", onlyUnwatched); }
    if (orderBtn) { orderBtn.textContent = prefs.order === "smart" ? "Smart" : "Po kolei"; orderBtn.classList.toggle("active", prefs.order === "linear"); }
    if (autoNextBtn) { autoNextBtn.textContent = prefs.autoNext ? "WŁ" : "WYŁ"; autoNextBtn.classList.toggle("active", prefs.autoNext); }
    renderSubjectChips(filtersEl, orderedSubjects, filterSubject, selectSubject);
    const activeObj = orderedSubjects.find((x) => x.slug === filterSubject);
    activeSubjLabel = activeObj ? activeObj.label : "Dla Ciebie";
    updateTriggerLabel(Boolean(filtersEl?.classList.contains("is-open")));
    renderProgress();
  };

  const mountNearby = (idx: number) => {
    feedEl.querySelectorAll<HTMLElement>(".short-slide").forEach((slide, i) => {
      const video = slide.querySelector("video") as HTMLVideoElement | null;
      if (!video) return;
      if (Math.abs(i - idx) <= 1) {
        if (!video.getAttribute("src")) video.setAttribute("src", video.dataset.src || "");
      } else if (video.getAttribute("src")) {
        video.pause(); video.removeAttribute("src"); video.load();
      }
      if (i === idx) audioCtrl.playWithFallback(video);
      else { video.muted = audioCtrl.isEffectivelyMuted(); video.pause(); }
    });
  };

  async function react(short: ShortItem, kind: "like" | "confused", btn: HTMLButtonElement, cntEl: HTMLElement) {
    const r = await fetch(`/api/shorts/${encodeURIComponent(short.id)}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
      body: JSON.stringify({ kind, deviceId: getDeviceId() }),
    });
    if (!r.ok) return;
    const data = await r.json();
    const st = (crowdMap[short.id] ||= defaultStat());
    st.likes = data.likes; st.confused = data.confused;
    if (kind === "like") st.myLike = data.active;
    if (kind === "confused") {
      st.myConfused = data.active;
      localState = recordWatchSignal(localState, short, data.active ? "confused_on" : "confused_off");
      writeJson(SHORTS_STATE_KEY, localState);
    }
    btn.classList.toggle("active", Boolean(data.active));
    cntEl.textContent = String(kind === "like" ? data.likes : data.confused);
  }

  function renderFeed() {
    if (!feedEl) return;
    observer?.disconnect();
    feed = buildFeed({ shorts, filterSubject, orderMode: prefs.order, onlyUnwatched, startEp, radarEvents, localState, crowdMap });
    startEp = null;
    feedEl.textContent = "";
    const cb = {
      getMuted: audioCtrl.isEffectivelyMuted,
      getAutoNext: () => prefs.autoNext,
      getQuizStreak: () => quizState.streak,
      onQuizAnswer: (short: ShortItem, ok: boolean) => {
        quizState = recordShortQuizAnswer(quizState, short.id, ok);
        writeJson(SHORTS_QUIZ_KEY, quizState);
        if (!ok) {
          localState = recordWatchSignal(localState, short, "confused_on");
          writeJson(SHORTS_STATE_KEY, localState);
        }
        renderProgress();
      },
      onToggleMute: audioCtrl.toggleMute,
      onUnmute: audioCtrl.forceUnmute,
      onReact: react,
      onOpenComments: (short: ShortItem, reasonTag: string) => drawer.open(short, reasonTag),
      onComplete: (short: ShortItem) => {
        if (completedSet.has(short.id)) return;
        completedSet.add(short.id);
        localState = recordWatchSignal(localState, short, "complete");
        writeJson(SHORTS_STATE_KEY, localState);
        renderProgress();
        sendShortSignal(short.id, "complete");
      },
      onRewatch: (short: ShortItem) => {
        localState = recordWatchSignal(localState, short, "rewatch");
        writeJson(SHORTS_STATE_KEY, localState);
        sendShortSignal(short.id, "rewatch");
      },
      onAdvance: (nextIdx: number) => feedEl.querySelector(`.short-slide[data-idx="${nextIdx}"]`)?.scrollIntoView({ behavior: "smooth" }),
    };
    feed.forEach((pick, i) => feedEl.appendChild(createShortSlide(pick, i, feed.length, crowdMap[pick.short.id] || defaultStat(), cb)));
    activeIdx = 0; enteredAt = Date.now();
    syncToggleBtns();
    if (!feed.length) return;
    if (feed[0]) { drawer.setActive(feed[0].short, feed[0].reasonTag, true); sendShortSignal(feed[0].short.id, "view"); }

    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting || e.intersectionRatio < 0.65) continue;
          const idx = Number((e.target as HTMLElement).dataset.idx);
          if (idx === activeIdx) continue;
          const prev = feed[activeIdx];
          if (prev && Date.now() - enteredAt < 3500 && !completedSet.has(prev.short.id)) {
            localState = recordWatchSignal(localState, prev.short, "fast_skip");
            writeJson(SHORTS_STATE_KEY, localState);
            sendShortSignal(prev.short.id, "fast_skip");
          }
          activeIdx = idx; enteredAt = Date.now();
          const cur = feed[idx];
          if (cur) {
            const url = new URL(window.location.href);
            url.searchParams.set("ep", cur.short.id);
            if (filterSubject === "all") url.searchParams.delete("subject");
            else url.searchParams.set("subject", filterSubject);
            history.replaceState(null, "", url.pathname + url.search);
            drawer.setActive(cur.short, cur.reasonTag, false);
            sendShortSignal(cur.short.id, "view");
          }
          mountNearby(idx);
        }
      },
      { root: feedEl, threshold: [0.65] },
    );
    feedEl.querySelectorAll(".short-slide").forEach((s) => observer?.observe(s));
    feedEl.scrollTop = 0;
    mountNearby(0);
  }

  subjTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!filtersEl) return;
    const opening = !filtersEl.classList.contains("is-open");
    if (opening && optsPop) { optsPop.hidden = true; optsBtn?.classList.remove("active"); }
    filtersEl.classList.toggle("is-open", opening);
    subjTrigger.setAttribute("aria-expanded", String(opening));
    subjTrigger.classList.toggle("active", opening);
    updateTriggerLabel(opening);
  });
  optsBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!optsPop) return;
    closeSubjMenu();
    optsPop.hidden = !optsPop.hidden;
    optsBtn.classList.toggle("active", !optsPop.hidden);
    if (!optsPop.hidden) renderProgress();
  });
  document.addEventListener("click", (e) => {
    const tgt = e.target as Element | null;
    if (optsPop && !optsPop.hidden && !tgt?.closest("#shorts-opts-pop") && !tgt?.closest("#shorts-opts-btn")) {
      optsPop.hidden = true; optsBtn?.classList.remove("active");
    }
    if (filtersEl?.classList.contains("is-open") && !tgt?.closest("#shorts-filters") && !tgt?.closest("#shorts-subj-trigger")) {
      closeSubjMenu();
    }
  });
  unwatchedBtn?.addEventListener("click", () => { onlyUnwatched = !onlyUnwatched; renderFeed(); });
  orderBtn?.addEventListener("click", () => { prefs.order = prefs.order === "smart" ? "linear" : "smart"; writeJson(SHORTS_PREFS_KEY, prefs); renderFeed(); });
  autoNextBtn?.addEventListener("click", () => {
    prefs.autoNext = !prefs.autoNext; writeJson(SHORTS_PREFS_KEY, prefs);
    feedEl.querySelectorAll<HTMLVideoElement>("video").forEach((v) => { v.loop = !prefs.autoNext; });
    syncToggleBtns();
  });
  document.addEventListener("keydown", (e) => {
    if (drawer.isDrawerOpen() || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName || "")) { if (e.key === "Escape") drawer.close(); return; }
    if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); feedEl.querySelector(`.short-slide[data-idx="${activeIdx + 1}"]`)?.scrollIntoView({ behavior: "smooth" }); }
    else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); feedEl.querySelector(`.short-slide[data-idx="${Math.max(0, activeIdx - 1)}"]`)?.scrollIntoView({ behavior: "smooth" }); }
    else if (e.key === " ") { e.preventDefault(); (feedEl.querySelector(`.short-slide[data-idx="${activeIdx}"] video`) as HTMLVideoElement | null)?.click(); }
    else if (e.key.toLowerCase() === "m") audioCtrl.toggleMute();
    else if (e.key === "1" || e.key.toLowerCase() === "a") {
      const slide = feedEl.querySelector(`.short-slide[data-idx="${activeIdx}"]`) as (HTMLElement & { __quizPick?: (k: "A" | "B") => boolean }) | null;
      slide?.__quizPick?.("A");
    } else if (e.key === "2" || e.key.toLowerCase() === "b") {
      const slide = feedEl.querySelector(`.short-slide[data-idx="${activeIdx}"]`) as (HTMLElement & { __quizPick?: (k: "A" | "B") => boolean }) | null;
      slide?.__quizPick?.("B");
    }
  });

  window.addEventListener("tpg:auth-change", (e) => {
    currentUserNick = (e as CustomEvent<{ nick?: string } | null>).detail?.nick || null;
  });
  window.addEventListener("tpg:sync-applied", () => {
    localState = readJson(SHORTS_STATE_KEY, emptyLocalState());
    quizState = readJson(SHORTS_QUIZ_KEY, emptyShortsQuizState());
    renderProgress();
  });
  bindShortsLive({ feedEl, getCrowdMap: () => crowdMap, setCommentBadge, onLiveComment: drawer.onLiveComment, onLiveCommentDeleted: drawer.onLiveCommentDeleted });

  Promise.all([
    fetch("/api/shorts/summary", { headers: { "x-device-id": getDeviceId() } }).then((r) => r.json()).catch(() => ({ summary: {} })),
    fetch("/api/auth/me").then((r) => r.json()).catch(() => ({ user: null })),
    fetch("/api/radar.json").then((r) => r.json()).catch(() => null),
  ]).then(([sumData, meData, radarData]) => {
    crowdMap = sumData?.summary || {};
    currentUserNick = meData?.user?.nick || null;
    if (Array.isArray(radarData?.events)) {
      radarEvents = radarData.events;
      orderedSubjects = buildOrderedShortSubjects(shorts, radarEvents, Date.now());
    }
    renderFeed();
  });
}
