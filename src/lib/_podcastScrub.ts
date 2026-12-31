export function createPodIcon(kind: "play" | "pause" | "check" | "next", size = 15): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  if (kind === "play") {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", "M7 4.5L19 12L7 19.5V4.5Z");
    p.setAttribute("fill", "currentColor");
    svg.appendChild(p);
  } else if (kind === "pause") {
    const r1 = document.createElementNS(ns, "rect");
    r1.setAttribute("x", "6"); r1.setAttribute("y", "4.5");
    r1.setAttribute("width", "4"); r1.setAttribute("height", "15");
    r1.setAttribute("fill", "currentColor");
    const r2 = document.createElementNS(ns, "rect");
    r2.setAttribute("x", "14"); r2.setAttribute("y", "4.5");
    r2.setAttribute("width", "4"); r2.setAttribute("height", "15");
    r2.setAttribute("fill", "currentColor");
    svg.append(r1, r2);
  } else if (kind === "check") {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", "M4.5 12.5L9.5 17.5L19.5 6.5");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2.4");
    p.setAttribute("stroke-linecap", "square");
    svg.appendChild(p);
  } else {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", "M5 5L15 12L5 19V5Z");
    p.setAttribute("fill", "currentColor");
    const bar = document.createElementNS(ns, "rect");
    bar.setAttribute("x", "17"); bar.setAttribute("y", "5");
    bar.setAttribute("width", "2.5"); bar.setAttribute("height", "14");
    bar.setAttribute("fill", "currentColor");
    svg.append(p, bar);
  }
  return svg;
}

export function attachPodcastScrub(opts: {
  bar: HTMLElement | null;
  fill: HTMLElement | null;
  audio: HTMLAudioElement;
  onScrubTime: (targetSec: number, duration: number) => void;
  onCommit: () => void;
}) {
  const { bar, fill, audio, onScrubTime, onCommit } = opts;
  let scrubbing = false;
  if (!bar) return { isScrubbing: () => false };

  const calc = (clientX: number) => {
    const rect = bar.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / (rect.width || 1)));
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    return { frac, target: frac * dur, dur };
  };

  bar.addEventListener("pointerdown", (e) => {
    if (!audio.duration || !Number.isFinite(audio.duration)) return;
    scrubbing = true;
    bar.classList.add("is-scrubbing");
    bar.setPointerCapture(e.pointerId);
    const { frac, target, dur } = calc(e.clientX);
    if (fill) fill.style.width = `${frac * 100}%`;
    onScrubTime(target, dur);
  });

  bar.addEventListener("pointermove", (e) => {
    if (!scrubbing) return;
    const { frac, target, dur } = calc(e.clientX);
    if (fill) fill.style.width = `${frac * 100}%`;
    onScrubTime(target, dur);
  });

  const endScrub = (e: PointerEvent) => {
    if (!scrubbing) return;
    scrubbing = false;
    bar.classList.remove("is-scrubbing");
    const { target, dur } = calc(e.clientX);
    if (dur > 0) audio.currentTime = target;
    onCommit();
  };

  bar.addEventListener("pointerup", endScrub);
  bar.addEventListener("pointercancel", () => {
    scrubbing = false;
    bar.classList.remove("is-scrubbing");
  });

  return { isScrubbing: () => scrubbing };
}
