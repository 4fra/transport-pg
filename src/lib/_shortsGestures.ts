function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function attachVideoGestures(opts: {
  video: HTMLVideoElement;
  wrap: HTMLElement;
  pauseInd: HTMLElement;
  speedPill: HTMLElement;
  bar: HTMLElement;
  fill: HTMLElement;
  scrubTime: HTMLElement;
  onDoubleTap: (xPx: number, yPx: number) => void;
}): void {
  const { video, wrap, pauseInd, speedPill, bar, fill, scrubTime, onDoubleTap } = opts;

  let holdTimer: number | null = null;
  let tapTimer: number | null = null;
  let lastTapAt = 0;
  let startY = 0;
  let longPressActive = false;
  let suppressNextClick = false;
  let scrubbing = false;

  const stopHold = () => {
    if (holdTimer !== null) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (longPressActive) {
      video.playbackRate = 1.0;
      speedPill.hidden = true;
      longPressActive = false;
      suppressNextClick = true;
      lastTapAt = 0;
      window.setTimeout(() => { suppressNextClick = false; }, 120);
    }
  };

  video.addEventListener("contextmenu", (e) => e.preventDefault());
  video.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    startY = e.clientY;
    if (holdTimer !== null) window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      holdTimer = null;
      if (video.paused) return;
      longPressActive = true;
      video.playbackRate = 2.0;
      speedPill.hidden = false;
    }, 260);
  });
  video.addEventListener("pointermove", (e) => {
    if (holdTimer !== null && Math.abs(e.clientY - startY) > 10) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
  });
  video.addEventListener("pointerup", stopHold);
  video.addEventListener("pointercancel", stopHold);
  video.addEventListener("pointerleave", stopHold);

  video.addEventListener("click", (e) => {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    const now = Date.now();
    if (e.isTrusted && now - lastTapAt < 280) {
      if (tapTimer !== null) {
        window.clearTimeout(tapTimer);
        tapTimer = null;
      }
      lastTapAt = 0;
      const rect = wrap.getBoundingClientRect();
      const xPx = Math.max(36, Math.min(rect.width - 36, e.clientX - rect.left));
      const yPx = Math.max(36, Math.min(rect.height - 36, e.clientY - rect.top));
      onDoubleTap(xPx, yPx);
      return;
    }
    if (!e.isTrusted) {
      if (video.paused) {
        video.play().catch(() => {});
        pauseInd.hidden = true;
      } else {
        video.pause();
        pauseInd.hidden = false;
      }
      return;
    }
    lastTapAt = now;
    if (tapTimer !== null) window.clearTimeout(tapTimer);
    tapTimer = window.setTimeout(() => {
      tapTimer = null;
      if (video.paused) {
        video.play().catch(() => {});
        pauseInd.hidden = true;
      } else {
        video.pause();
        pauseInd.hidden = false;
      }
    }, 240);
  });

  const seekAt = (clientX: number) => {
    if (!video.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    video.currentTime = ratio * video.duration;
    fill.style.width = `${ratio * 100}%`;
    scrubTime.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
  };

  bar.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    scrubbing = true;
    bar.classList.add("is-scrubbing");
    scrubTime.hidden = false;
    try { bar.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    seekAt(e.clientX);
  });
  bar.addEventListener("pointermove", (e) => {
    if (!scrubbing) return;
    e.stopPropagation();
    seekAt(e.clientX);
  });
  const endScrub = (e: PointerEvent) => {
    if (!scrubbing) return;
    scrubbing = false;
    bar.classList.remove("is-scrubbing");
    scrubTime.hidden = true;
    try { bar.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  bar.addEventListener("pointerup", endScrub);
  bar.addEventListener("pointercancel", endScrub);
  bar.addEventListener("click", (e) => e.stopPropagation());
}
