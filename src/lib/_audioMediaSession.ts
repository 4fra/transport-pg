import { clampSeekTime } from "./audioPlayerHelpers.js";

export function updateMediaPosition(audio: HTMLAudioElement): void {
  if (!("mediaSession" in navigator) || !("setPositionState" in navigator.mediaSession)) return;
  const dur = audio.duration;
  if (!Number.isFinite(dur) || dur <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: dur,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(Math.max(0, audio.currentTime || 0), dur),
    });
  } catch {
    // Ignore unsupported browser state transitions.
  }
}

export function registerMediaSession(audio: HTMLAudioElement, title: string, subjectTitle: string): void {
  if (!("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: subjectTitle || "Transport PG",
      album: "Transport PG",
      artwork: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    });
    navigator.mediaSession.setActionHandler("play", () => {
      void audio.play().catch(() => {});
    });
    navigator.mediaSession.setActionHandler("pause", () => audio.pause());
    navigator.mediaSession.setActionHandler("seekbackward", (details) => {
      const offset = details.seekOffset || 15;
      audio.currentTime = clampSeekTime(audio.currentTime, -offset, audio.duration);
      updateMediaPosition(audio);
    });
    navigator.mediaSession.setActionHandler("seekforward", (details) => {
      const offset = details.seekOffset || 15;
      audio.currentTime = clampSeekTime(audio.currentTime, offset, audio.duration);
      updateMediaPosition(audio);
    });
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (typeof details.seekTime !== "number") return;
      audio.currentTime = clampSeekTime(0, details.seekTime, audio.duration);
      updateMediaPosition(audio);
    });
    navigator.mediaSession.playbackState = "playing";
    updateMediaPosition(audio);
  } catch {
    // Media Session handlers are optional across browsers.
  }
}
