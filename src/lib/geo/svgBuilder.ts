import type { GeoPrimitive, GeoStep } from "./types.js";

function esc(raw: string): string {
  return String(raw)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

interface Palette {
  bg: string;
  grid: string;
  ink: string;
  muted: string;
  accent: string;
  arc: string;
  fill: string;
}

const SCREEN_PALETTE: Palette = {
  bg: "var(--bg, #121212)",
  grid: "rgba(128,128,128,0.12)",
  ink: "var(--fg, #e6edf3)",
  muted: "var(--line-strong, #8b949e)",
  accent: "var(--accent, #58a6ff)",
  arc: "var(--warn, #e3b341)",
  fill: "rgba(88,166,255,0.14)",
};

const PRINT_PALETTE: Palette = {
  bg: "#ffffff",
  grid: "#e5e7eb",
  ink: "#111111",
  muted: "#4b5563",
  accent: "#1769e0",
  arc: "#9a5400",
  fill: "rgba(23,105,224,0.12)",
};

function drawArrowHead(x1: number, y1: number, x2: number, y2: number, color: string): string {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = 9;
  const ax = x2 - len * Math.cos(ang - 0.38);
  const ay = y2 - len * Math.sin(ang - 0.38);
  const bx = x2 - len * Math.cos(ang + 0.38);
  const by = y2 - len * Math.sin(ang + 0.38);
  return `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}" fill="${color}" />`;
}

function renderPrimitive(p: GeoPrimitive, active: boolean, pal: Palette): string {
  if (p.kind === "axis") {
    const stroke = active ? pal.accent : pal.ink;
    const lx = p.lx ?? p.x2 + 6;
    const ly = p.ly ?? p.y2 + 4;
    return [
      `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${stroke}" stroke-width="${active ? 2.4 : 1.7}" />`,
      `<text x="${lx}" y="${ly}" fill="${stroke}" font-size="13" font-family="ui-monospace, monospace" font-weight="700">${esc(p.label)}</text>`,
    ].join("");
  }

  if (p.kind === "line") {
    const stroke = active ? pal.accent : p.style === "thin" || p.style === "aux" ? pal.muted : pal.ink;
    const labelSvg = p.label
      ? `<text x="${p.lx ?? (p.x1 + p.x2) / 2 + 5}" y="${p.ly ?? (p.y1 + p.y2) / 2 - 5}" fill="${active ? pal.accent : pal.ink}" font-size="12" font-family="ui-monospace, monospace">${esc(p.label)}</text>`
      : "";
    if (p.style === "slope") {
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 1.9;
      const ny = (dx / len) * 1.9;
      return [
        `<g data-geo-style="slope">`,
        `<line x1="${(p.x1 + nx).toFixed(1)}" y1="${(p.y1 + ny).toFixed(1)}" x2="${(p.x2 + nx).toFixed(1)}" y2="${(p.y2 + ny).toFixed(1)}" stroke="${stroke}" stroke-width="${active ? 1.8 : 1.3}" />`,
        `<line x1="${(p.x1 - nx).toFixed(1)}" y1="${(p.y1 - ny).toFixed(1)}" x2="${(p.x2 - nx).toFixed(1)}" y2="${(p.y2 - ny).toFixed(1)}" stroke="${stroke}" stroke-width="${active ? 1.8 : 1.3}" />`,
        drawArrowHead(p.x1, p.y1, p.x2, p.y2, stroke),
        labelSvg,
        `</g>`,
      ].join("");
    }
    const width = p.style === "bold" ? (active ? 3.2 : 2.7) : p.style === "dashed" ? (active ? 2.6 : 2.2) : active ? 1.9 : 1.2;
    const dash = p.style === "dashed" ? ` stroke-dasharray="7 5"` : p.style === "aux" ? ` stroke-dasharray="3 3"` : "";
    const arrow = p.arrow ? drawArrowHead(p.x1, p.y1, p.x2, p.y2, stroke) : "";
    return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${stroke}" stroke-width="${width}"${dash} stroke-linecap="square" />${arrow}${labelSvg}`;
  }

  if (p.kind === "arc") {
    const stroke = active ? pal.arc : pal.muted;
    const width = p.style === "bold" ? 2.4 : active ? 1.9 : 1.2;
    const dash = p.style === "aux" ? ` stroke-dasharray="4 3"` : "";
    const centerMark = p.markCenter
      ? `<circle cx="${p.cx}" cy="${p.cy}" r="2.2" fill="${stroke}" />`
      : "";
    if (p.a1 === undefined || p.a2 === undefined) {
      return `${centerMark}<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="none" stroke="${stroke}" stroke-width="${width}"${dash} />`;
    }
    const r1 = (p.a1 * Math.PI) / 180;
    const r2 = (p.a2 * Math.PI) / 180;
    const sx = p.cx + p.r * Math.cos(r1);
    const sy = p.cy + p.r * Math.sin(r1);
    const ex = p.cx + p.r * Math.cos(r2);
    const ey = p.cy + p.r * Math.sin(r2);
    const large = Math.abs(p.a2 - p.a1) > 180 ? 1 : 0;
    const sweep = p.a2 >= p.a1 ? 1 : 0;
    return `${centerMark}<path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${p.r} ${p.r} 0 ${large} ${sweep} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${width}"${dash} />`;
  }

  if (p.kind === "poly") {
    const pts = p.pts.map(([x, y]) => `${x},${y}`).join(" ");
    if (p.style === "fill") {
      return `<polygon points="${pts}" fill="${pal.fill}" stroke="${active ? pal.accent : pal.ink}" stroke-width="${active ? 2.4 : 1.4}" />`;
    }
    const stroke = active ? pal.accent : p.style === "thin" ? pal.muted : pal.ink;
    const width = p.style === "bold" ? (active ? 3 : 2.6) : p.style === "dashed" ? 2.1 : 1.2;
    const dash = p.style === "dashed" ? ` stroke-dasharray="7 5"` : "";
    return `<polygon points="${pts}" fill="none" stroke="${stroke}" stroke-width="${width}"${dash} />`;
  }

  if (p.kind === "pt") {
    const fill = active ? pal.accent : pal.ink;
    return `<circle cx="${p.x}" cy="${p.y}" r="${active ? 4.2 : 3.2}" fill="${fill}" /><text x="${p.x + (p.dx ?? 7)}" y="${p.y + (p.dy ?? -6)}" fill="${fill}" font-size="12" font-family="ui-monospace, monospace" font-weight="700">${esc(p.label)}</text>`;
  }

  if (p.kind === "rightAngle") {
    const stroke = active ? pal.accent : pal.muted;
    const s = 9;
    return `<path d="M 0 ${-s} L ${s} ${-s} L ${s} 0" transform="translate(${p.x} ${p.y}) rotate(${p.angleDeg})" fill="none" stroke="${stroke}" stroke-width="1.2" /><circle cx="${p.x + 4 * Math.cos(((p.angleDeg - 45) * Math.PI) / 180)}" cy="${p.y + 4 * Math.sin(((p.angleDeg - 45) * Math.PI) / 180)}" r="1.2" fill="${stroke}" />`;
  }

  return `<text x="${p.x}" y="${p.y}" fill="${active ? pal.accent : p.muted ? pal.muted : pal.ink}" font-size="12" font-family="system-ui, sans-serif" font-weight="${p.muted ? 500 : 600}">${esc(p.text)}</text>`;
}

export function renderGeoSvg(
  steps: GeoStep[],
  activeStepIndex: number,
  options: { printable?: boolean; title?: string; width?: number; height?: number } = {},
): string {
  const printable = Boolean(options.printable);
  const pal = printable ? PRINT_PALETTE : SCREEN_PALETTE;
  const w = options.width ?? 640;
  const h = options.height ?? 400;
  const maxStep = printable ? 0 : Math.max(0, Math.min(activeStepIndex, steps.length - 1));
  const bgRect = `<rect x="0" y="0" width="${w}" height="${h}" fill="${pal.bg}" />`;
  const grid = printable
    ? `<defs><pattern id="geo-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="${pal.grid}" stroke-width="0.6" /></pattern></defs><rect x="0" y="0" width="${w}" height="${h}" fill="url(#geo-grid)" />`
    : "";
  const header = printable && options.title
    ? `<text x="16" y="24" fill="${pal.ink}" font-size="14" font-family="system-ui, sans-serif" font-weight="700">${esc(options.title)} (arkusz startowy)</text>`
    : "";
  const body = steps
    .slice(0, maxStep + 1)
    .map((step, idx) => {
      const isActive = !printable && maxStep > 0 && idx === maxStep;
      const gContent = step.primitives.map((p) => renderPrimitive(p, isActive, pal)).join("");
      return `<g data-geo-step="${idx}">${gContent}</g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(options.title ?? "Konstrukcja geometryczna")}">${bgRect}${grid}${header}${body}</svg>`;
}

export function renderPrimitivesSvg(
  primitives: GeoPrimitive[],
  options: { width?: number; height?: number; highlightAll?: boolean; ariaLabel?: string } = {},
): string {
  const w = options.width ?? 360;
  const h = options.height ?? 200;
  const body = primitives.map((p) => renderPrimitive(p, Boolean(options.highlightAll), SCREEN_PALETTE)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(options.ariaLabel ?? "Schemat geometryczny")}">${`<rect x="0" y="0" width="${w}" height="${h}" fill="${SCREEN_PALETTE.bg}" />`}${body}</svg>`;
}
