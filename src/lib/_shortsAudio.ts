import { createIcon } from "./_shortsIcons.js";
import { writeJson } from "./_shortsState.js";
import { SHORTS_PREFS_KEY } from "./_storageKeys.js";

export interface ShortsPrefs {
  muted: boolean;
  autoNext: boolean;
  order: "smart" | "linear";
}

export function createShortsAudioController(
  feedEl: HTMLElement,
  prefs: ShortsPrefs,
  getActiveIdx: () => number,
) {
  let autoplayMutedFallback = false;

  const isEffectivelyMuted = () => prefs.muted || autoplayMutedFallback;

  const applyMuteUi = () => {
    const effMuted = isEffectivelyMuted();
    feedEl.querySelectorAll<HTMLVideoElement>("video").forEach((v) => {
      v.muted = effMuted;
    });
    feedEl.querySelectorAll<HTMLButtonElement>("[data-unmute-pill]").forEach((p) => {
      p.hidden = !autoplayMutedFallback || prefs.muted;
    });
    feedEl.querySelectorAll<HTMLButtonElement>("[data-mute-btn]").forEach((b) => {
      b.textContent = "";
      b.classList.toggle("active", !effMuted);
      const lbl = document.createElement("span");
      lbl.textContent = effMuted ? "Wycisz." : "Dźwięk";
      b.append(createIcon(effMuted ? "volumeOff" : "volumeOn", 19), lbl);
    });
  };

  const playActive = () => {
    const v = feedEl.querySelector(`.short-slide[data-idx="${getActiveIdx()}"] video`) as HTMLVideoElement | null;
    if (v) v.play().catch(() => {});
  };

  const toggleMute = () => {
    if (autoplayMutedFallback) {
      autoplayMutedFallback = false;
      prefs.muted = false;
    } else {
      prefs.muted = !prefs.muted;
    }
    writeJson(SHORTS_PREFS_KEY, prefs);
    applyMuteUi();
    if (!prefs.muted) playActive();
  };

  const forceUnmute = () => {
    autoplayMutedFallback = false;
    prefs.muted = false;
    writeJson(SHORTS_PREFS_KEY, prefs);
    applyMuteUi();
    playActive();
  };

  const playWithFallback = (video: HTMLVideoElement) => {
    video.muted = isEffectivelyMuted();
    const playRes = video.play();
    if (playRes && typeof playRes.catch === "function") {
      playRes.catch(() => {
        if (!prefs.muted) {
          autoplayMutedFallback = true;
          video.muted = true;
          applyMuteUi();
          video.play().catch(() => {});
        }
      });
    }
  };

  const unlockOnGesture = (e: Event) => {
    if (!autoplayMutedFallback || prefs.muted) return;
    if ((e.target as Element | null)?.closest("[data-mute-btn]")) return;
    autoplayMutedFallback = false;
    applyMuteUi();
  };
  document.addEventListener("pointerdown", unlockOnGesture, { passive: true });
  document.addEventListener("keydown", unlockOnGesture);

  return { isEffectivelyMuted, applyMuteUi, toggleMute, forceUnmute, playWithFallback };
}
