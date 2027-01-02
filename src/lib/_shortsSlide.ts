import type { ShortItem } from "../schemas/content.js";
import { attachVideoGestures } from "./_shortsGestures.js";
import { createIcon } from "./_shortsIcons.js";
import { attachShortQuiz } from "./_shortsQuizUi.js";
import type { FeedPick, ShortCrowdStat } from "./shortsFeedEngine.js";

export interface SlideCallbacks {
  getMuted: () => boolean;
  getAutoNext: () => boolean;
  getQuizStreak: () => number;
  onQuizAnswer: (short: ShortItem, ok: boolean) => void;
  onToggleMute: () => void;
  onUnmute: () => void;
  onReact: (short: ShortItem, kind: "like" | "confused", btn: HTMLButtonElement, cntEl: HTMLElement) => void;
  onOpenComments: (short: ShortItem, reasonTag: string) => void;
  onComplete: (short: ShortItem) => void;
  onRewatch: (short: ShortItem) => void;
  onAdvance: (nextIdx: number) => void;
}

export function createShortSlide(
  pick: FeedPick,
  idx: number,
  total: number,
  st: ShortCrowdStat,
  cb: SlideCallbacks,
): HTMLElement {
  const { short, reasonTag } = pick;
  const slide = document.createElement("article");
  slide.className = "short-slide";
  slide.dataset.idx = String(idx);
  slide.dataset.shortId = short.id;

  const wrap = document.createElement("div");
  wrap.className = "short-video-wrap";

  const video = document.createElement("video");
  video.className = "short-video";
  video.dataset.src = short.videoPath;
  video.poster = short.posterPath;
  video.playsInline = true;
  video.loop = !cb.getAutoNext();
  video.preload = "metadata";
  video.muted = cb.getMuted();

  const unmutePill = document.createElement("button");
  unmutePill.type = "button";
  unmutePill.className = "short-unmute-pill";
  unmutePill.dataset.unmutePill = "1";
  unmutePill.hidden = true;
  unmutePill.setAttribute("aria-label", "Włącz dźwięk");
  unmutePill.appendChild(createIcon("volumeOff", 16));
  unmutePill.addEventListener("click", (e) => {
    e.stopPropagation();
    cb.onUnmute();
  });

  const pauseInd = document.createElement("div");
  pauseInd.className = "short-pause-ind";
  pauseInd.appendChild(createIcon("pause", 26));
  pauseInd.hidden = true;

  const speedPill = document.createElement("div");
  speedPill.className = "short-speed-pill";
  speedPill.textContent = "2×";
  speedPill.hidden = true;

  const scrubTime = document.createElement("div");
  scrubTime.className = "short-scrub-time";
  scrubTime.hidden = true;

  const bar = document.createElement("div");
  bar.className = "short-progress";
  const track = document.createElement("div");
  track.className = "short-progress-track";
  const fill = document.createElement("i");
  track.appendChild(fill);
  bar.appendChild(track);

  let onDoubleTapLike: (() => void) | null = null;
  attachVideoGestures({
    video,
    wrap,
    pauseInd,
    speedPill,
    bar,
    fill,
    scrubTime,
    onDoubleTap: (xPx, yPx) => {
      const burst = document.createElement("div");
      burst.className = "short-heart-burst";
      burst.style.left = `${xPx}px`;
      burst.style.top = `${yPx}px`;
      burst.appendChild(createIcon("like", 76));
      wrap.appendChild(burst);
      window.setTimeout(() => burst.remove(), 660);
      onDoubleTapLike?.();
    },
  });

  let markedDone = false;
  video.addEventListener("timeupdate", () => {
    if (!video.duration || bar.classList.contains("is-scrubbing")) return;
    const pct = Math.min(100, (video.currentTime / video.duration) * 100);
    fill.style.width = `${pct}%`;
    if (pct >= 82 && !markedDone) {
      markedDone = true;
      cb.onComplete(short);
    }
  });
  video.addEventListener("ended", () => {
    if (cb.getAutoNext()) cb.onAdvance(idx + 1);
    else cb.onRewatch(short);
  });

  wrap.append(video, unmutePill, speedPill, pauseInd, scrubTime, bar);
  const quizCtrl = attachShortQuiz({
    wrap,
    video,
    short,
    getStreak: cb.getQuizStreak,
    onAnswer: cb.onQuizAnswer,
  });
  if (quizCtrl) {
    (slide as HTMLElement & { __quizPick?: (k: "A" | "B") => boolean }).__quizPick = quizCtrl.triggerKey;
  }

  const actionBar = document.createElement("div");
  actionBar.className = "short-bar";

  const metaRow = document.createElement("div");
  metaRow.className = "short-bar-meta";
  const rTag = document.createElement("span");
  const rCls =
    reasonTag === "PILNE"
      ? "short-tag-pilne"
      : reasonTag === "HIT ROKU"
        ? "short-tag-hit"
        : reasonTag === "POWTÓRKA"
          ? "short-tag-powtorka"
          : "";
  rTag.className = `short-tag ${rCls}`;
  rTag.textContent = reasonTag;

  const subjLink = document.createElement("a");
  subjLink.className = "short-subj-link";
  subjLink.href = `/s1/${short.subjectSlug}`;
  subjLink.textContent = `${short.subjectTitle} #${short.num}`;
  metaRow.append(rTag, subjLink);

  const navPair = document.createElement("div");
  navPair.className = "short-nav-pair";
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "sact-btn";
  prevBtn.title = "Poprzedni (↑)";
  prevBtn.disabled = idx === 0;
  prevBtn.appendChild(createIcon("up", 20));
  prevBtn.addEventListener("click", () => cb.onAdvance(Math.max(0, idx - 1)));

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "sact-btn";
  nextBtn.title = "Następny (↓)";
  nextBtn.disabled = idx >= total - 1;
  nextBtn.appendChild(createIcon("down", 20));
  nextBtn.addEventListener("click", () => cb.onAdvance(Math.min(total - 1, idx + 1)));
  navPair.append(prevBtn, nextBtn);

  const grid = document.createElement("div");
  grid.className = "short-actions-grid";

  const mkStatBtn = (icon: Parameters<typeof createIcon>[0], count: number, title: string, extraCls: string, active: boolean) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `sact-btn${extraCls}${active ? " active" : ""}`;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    const cnt = document.createElement("span");
    cnt.textContent = String(count);
    btn.append(createIcon(icon, 19), cnt);
    return { btn, cnt };
  };

  const like = mkStatBtn("like", st.likes, "Lubię to", " is-heart", st.myLike);
  like.cnt.dataset.likeCount = short.id;
  like.btn.addEventListener("click", () => cb.onReact(short, "like", like.btn, like.cnt));
  onDoubleTapLike = () => {
    if (!like.btn.classList.contains("active")) {
      cb.onReact(short, "like", like.btn, like.cnt);
    }
    like.btn.classList.add("is-pop");
    window.setTimeout(() => like.btn.classList.remove("is-pop"), 200);
  };

  const conf = mkStatBtn("confused", st.confused, "Nie czaję", " warn", st.myConfused);
  conf.cnt.dataset.confusedCount = short.id;
  conf.btn.addEventListener("click", () => cb.onReact(short, "confused", conf.btn, conf.cnt));

  const comm = mkStatBtn("comment", st.comments, "Komentarze", "", false);
  comm.cnt.dataset.commentCount = short.id;
  comm.btn.addEventListener("click", () => cb.onOpenComments(short, reasonTag));

  const muteBtn = document.createElement("button");
  muteBtn.type = "button";
  muteBtn.className = "sact-btn";
  muteBtn.dataset.muteBtn = "1";
  muteBtn.title = "Dźwięk (M)";
  muteBtn.setAttribute("aria-label", "Dźwięk");
  const muteLbl = document.createElement("span");
  muteLbl.textContent = cb.getMuted() ? "Wycisz." : "Dźwięk";
  muteBtn.append(createIcon(cb.getMuted() ? "volumeOff" : "volumeOn", 19), muteLbl);
  muteBtn.addEventListener("click", cb.onToggleMute);

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.className = "sact-btn";
  shareBtn.title = "Kopiuj link";
  shareBtn.setAttribute("aria-label", "Kopiuj link");
  const shareLbl = document.createElement("span");
  shareLbl.textContent = "Link";
  shareBtn.append(createIcon("link", 19), shareLbl);
  shareBtn.addEventListener("click", () => {
    const url = `${window.location.origin}/shorts?ep=${short.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    shareLbl.textContent = "OK";
    setTimeout(() => { shareLbl.textContent = "Link"; }, 1200);
  });

  const propLink = document.createElement("a");
  propLink.className = "sact-btn";
  propLink.href = `/propozycje?from=${encodeURIComponent(`/shorts?ep=${short.id}`)}`;
  propLink.title = "Zgłoś uwagę";
  propLink.setAttribute("aria-label", "Zgłoś uwagę");
  const propLbl = document.createElement("span");
  propLbl.textContent = "Zgłoś";
  propLink.append(createIcon("flag", 19), propLbl);

  grid.append(like.btn, conf.btn, comm.btn, muteBtn, shareBtn, propLink);
  actionBar.append(metaRow, navPair, grid);
  slide.append(wrap, actionBar);
  return slide;
}
