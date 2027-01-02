export type StrokeTone = "fg" | "accent" | "warn" | "ok" | "danger";

const TONE_COLOR: Record<StrokeTone, string> = {
  fg: "currentColor",
  accent: "var(--accent)",
  warn: "var(--warn)",
  ok: "var(--ok)",
  danger: "var(--danger)",
};

export function svgShell(id: string, ariaLabel: string, body: string): string {
  const safeLabel = ariaLabel.replaceAll('"', "&quot;");
  const marker = (tone: StrokeTone) =>
    `<marker id="${id}-m-${tone}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0,1.5 L9,5 L0,8.5 z" fill="${TONE_COLOR[tone]}"/></marker>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 220" role="img" aria-label="${safeLabel}" class="fbd-svg">`,
    `<defs>${(["fg", "accent", "warn", "ok", "danger"] as StrokeTone[]).map(marker).join("")}</defs>`,
    body,
    `</svg>`,
  ].join("");
}

export function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: { tone?: StrokeTone; width?: number; dash?: string; opacity?: number } = {},
): string {
  const color = TONE_COLOR[opts.tone ?? "fg"];
  const dash = opts.dash ? ` stroke-dasharray="${opts.dash}"` : "";
  const op = opts.opacity !== undefined ? ` opacity="${opts.opacity}"` : "";
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${opts.width ?? 1.8}"${dash}${op} stroke-linecap="round"/>`;
}

export function vec(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tone: StrokeTone,
  width = 2.2,
): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${TONE_COLOR[tone]}" stroke-width="${width}" stroke-linecap="round" marker-end="url(#${id}-m-${tone})"/>`;
}

export function axis(id: string, x1: number, y1: number, x2: number, y2: number, text: string, lx: number, ly: number): string {
  return `${vec(id, x1, y1, x2, y2, "fg", 1.1).replace("stroke=", 'opacity="0.55" stroke=')}${label(lx, ly, text, "fg", "middle", 11)}`;
}

export function sub(base: string, idx: string): string {
  return `${base}<tspan dy="3" font-size="8.5">${idx}</tspan><tspan dy="-3"></tspan>`;
}

export function label(
  x: number,
  y: number,
  text: string,
  tone: StrokeTone = "fg",
  anchor: "start" | "middle" | "end" = "middle",
  size = 12,
): string {
  return `<text x="${x}" y="${y}" fill="${TONE_COLOR[tone]}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="${size}" font-weight="600" text-anchor="${anchor}">${text}</text>`;
}

export function poly(
  points: string,
  opts: { fill?: string; fillOpacity?: number; tone?: StrokeTone; width?: number } = {},
): string {
  const fill = opts.fill ?? "none";
  const fo = opts.fillOpacity !== undefined ? ` fill-opacity="${opts.fillOpacity}"` : "";
  return `<polygon points="${points}" fill="${fill}"${fo} stroke="${TONE_COLOR[opts.tone ?? "fg"]}" stroke-width="${opts.width ?? 1.8}" stroke-linejoin="round"/>`;
}

export function rectBox(
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { rotate?: [number, number, number]; fill?: string; text?: string } = {},
): string {
  const tf = opts.rotate ? ` transform="rotate(${opts.rotate[0]} ${opts.rotate[1]} ${opts.rotate[2]})"` : "";
  const body = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${opts.fill ?? "currentColor"}" fill-opacity="0.1" stroke="currentColor" stroke-width="1.8"/>`;
  const txt = opts.text ? label(x + w / 2, y + h / 2 + 4, opts.text, "fg", "middle", 12) : "";
  return `<g${tf}>${body}${txt}</g>`;
}

export function circleObj(cx: number, cy: number, r: number, fillOpacity = 0.12): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" fill-opacity="${fillOpacity}" stroke="currentColor" stroke-width="1.9"/>`;
}

export function angleArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad = (d: number) => (d * Math.PI) / 180;
  const x1 = (cx + r * Math.cos(rad(startDeg))).toFixed(1);
  const y1 = (cy - r * Math.sin(rad(startDeg))).toFixed(1);
  const x2 = (cx + r * Math.cos(rad(endDeg))).toFixed(1);
  const y2 = (cy - r * Math.sin(rad(endDeg))).toFixed(1);
  return `<path d="M ${x1} ${y1} A ${r} ${r} 0 0 0 ${x2} ${y2}" fill="none" stroke="currentColor" stroke-width="1.3" opacity="0.8"/>`;
}

export function groundHatch(x1: number, x2: number, y: number): string {
  const marks: string[] = [line(x1, y, x2, y, { width: 2 })];
  for (let x = x1 + 6; x < x2; x += 14) {
    marks.push(line(x, y, x - 6, y + 8, { width: 1.1, opacity: 0.45 }));
  }
  return marks.join("");
}

export function arcArrow(id: string, d: string, tone: StrokeTone = "ok"): string {
  return `<path d="${d}" fill="none" stroke="${TONE_COLOR[tone]}" stroke-width="2" marker-end="url(#${id}-m-${tone})"/>`;
}
