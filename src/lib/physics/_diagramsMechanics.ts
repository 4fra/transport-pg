import {
  angleArc,
  axis,
  circleObj,
  groundHatch,
  label,
  line,
  poly,
  rectBox,
  sub,
  svgShell,
  vec,
} from "./_svgPrimitives.js";

function rampBase(id: string, mode: "up" | "down"): string {
  const ramp = [
    poly("70,180 350,180 350,55", { fill: "currentColor", fillOpacity: 0.06, width: 1.9 }),
    groundHatch(45, 375, 180),
    angleArc(70, 180, 42, 0, 24),
    label(122, 172, "α", "fg", "start", 12),
  ].join("");
  const box = `<g transform="translate(210 118) rotate(-24.06)">
    <rect x="-28" y="-34" width="56" height="34" fill="currentColor" fill-opacity="0.11" stroke="currentColor" stroke-width="1.8"/>
    ${label(0, -13, "m", "fg", "middle", 12)}
  </g>`;
  const cx = 203;
  const cy = 102;
  const axes = [
    axis(id, cx, cy, cx + 85, cy - 38, "x", cx + 94, cy - 41),
    axis(id, cx, cy, cx - 28, cy - 63, "y", cx - 32, cy - 69),
  ].join("");
  // Shortened mg (56 px) so label clears the ground hatch line y=180
  const forces = [
    vec(id, cx, cy, cx - 20, cy - 46, "accent"),
    label(cx - 29, cy - 40, "N", "accent", "end", 12),
    vec(id, cx, cy, cx, cy + 56, "warn"),
    label(cx + 9, cy + 62, "mg", "warn", "start", 12),
    line(cx, cy + 56, cx + 21, cy + 47, { tone: "warn", dash: "4 3", width: 1.2, opacity: 0.72 }),
    line(cx, cy + 56, cx - 21, cy + 9, { tone: "warn", dash: "4 3", width: 1.2, opacity: 0.72 }),
    vec(id, cx, cy, cx + 21, cy + 47, "warn", 1.5),
    label(cx + 28, cy + 50, "mg cosα", "warn", "start", 10),
    vec(id, cx, cy, cx - 21, cy + 9, "warn", 1.5),
    label(cx - 46, cy + 4, "mg sinα", "warn", "end", 10),
  ].join("");

  if (mode === "up") {
    return svgShell(
      id,
      "Schemat sił działających na skrzynię ciągniętą siłą F w górę rampy",
      [
        ramp,
        box,
        axes,
        forces,
        vec(id, cx + 18, cy - 22, cx + 70, cy - 45, "ok", 2.4),
        label(cx + 46, cy - 47, "F", "ok", "middle", 13),
        vec(id, cx - 6, cy + 16, cx - 54, cy + 37, "danger"),
        label(cx - 58, cy + 49, sub("T", "k"), "danger", "end", 12),
        label(346, 30, `${sub("v", "0")}, ruch w górę`, "ok", "end", 11),
      ].join(""),
    );
  }
  return svgShell(
    id,
    "Schemat sił działających na ciało zsuwające się po równi pochyłej z tarciem",
    [
      ramp,
      box,
      axes,
      forces,
      vec(id, cx + 14, cy + 8, cx + 62, cy - 13, "danger"),
      label(cx + 68, cy - 4, sub("T", "k"), "danger", "start", 12),
      vec(id, 132, 130, 92, 148, "ok", 2.0),
      label(106, 126, "a", "ok", "middle", 12),
    ].join(""),
  );
}

export function diagramRampPullUp(id: string): string {
  return rampBase(id, "up");
}

export function diagramRampSlideDown(id: string): string {
  return rampBase(id, "down");
}

export function diagramTwoBlocksFlat(id: string): string {
  return svgShell(
    id,
    "Schemat sił dla dwóch klocków połączonych nicią na poziomej powierzchni z tarciem",
    [
      groundHatch(30, 390, 152),
      axis(id, 46, 194, 160, 194, "x", 168, 197),
      rectBox(80, 114, 62, 38, { text: sub("m", "1") }),
      rectBox(206, 108, 72, 44, { text: sub("m", "2") }),
      line(142, 133, 206, 133, { width: 2 }),
      vec(id, 142, 133, 170, 133, "accent"),
      label(158, 124, "S", "accent", "middle", 11),
      vec(id, 206, 133, 178, 133, "accent"),
      label(190, 124, "S", "accent", "middle", 11),
      vec(id, 278, 130, 348, 130, "ok", 2.4),
      label(334, 120, "F", "ok", "middle", 13),
      vec(id, 111, 114, 111, 66, "accent"),
      label(111, 58, sub("N", "1"), "accent", "middle", 11),
      vec(id, 111, 152, 111, 190, "warn"),
      label(111, 205, `${sub("m", "1")}g`, "warn", "middle", 11),
      vec(id, 242, 108, 242, 60, "accent"),
      label(242, 52, sub("N", "2"), "accent", "middle", 11),
      vec(id, 242, 152, 242, 190, "warn"),
      label(242, 205, `${sub("m", "2")}g`, "warn", "middle", 11),
      vec(id, 80, 150, 42, 150, "danger"),
      label(44, 140, sub("T", "1"), "danger", "middle", 11),
      vec(id, 206, 150, 172, 150, "danger"),
      label(178, 170, sub("T", "2"), "danger", "middle", 11),
      vec(id, 290, 68, 342, 68, "ok", 1.9),
      label(316, 60, "a", "ok", "middle", 12),
    ].join(""),
  );
}

export function diagramPulleyTableHang(id: string): string {
  return svgShell(
    id,
    "Schemat sił układu z klockiem na poziomej powierzchni, bloczkiem i wiszącym ciężarkiem",
    [
      poly("50,104 282,104 282,202 50,202", { fill: "currentColor", fillOpacity: 0.05, width: 1.8 }),
      line(282, 104, 304, 84, { width: 2.2 }),
      circleObj(304, 84, 14, 0.14),
      line(174, 70, 304, 70, { width: 1.8 }),
      line(318, 84, 318, 132, { width: 1.8 }),
      rectBox(112, 64, 62, 40, { text: sub("m", "1") }),
      rectBox(298, 132, 40, 40, { text: sub("m", "2") }),
      vec(id, 143, 64, 143, 24, "accent"),
      label(153, 30, "N", "accent", "start", 11),
      vec(id, 143, 104, 143, 148, "warn"),
      label(143, 162, `${sub("m", "1")}g`, "warn", "middle", 11),
      vec(id, 112, 100, 66, 100, "danger"),
      label(78, 92, sub("T", "k"), "danger", "middle", 11),
      vec(id, 174, 70, 224, 70, "accent"),
      label(210, 62, "S", "accent", "middle", 11),
      vec(id, 318, 132, 318, 98, "accent"),
      label(330, 112, "S", "accent", "start", 11),
      vec(id, 318, 172, 318, 208, "warn"),
      label(330, 204, `${sub("m", "2")}g`, "warn", "start", 11),
      vec(id, 358, 132, 358, 176, "ok", 2),
      label(369, 158, "a", "ok", "start", 12),
      label(62, 26, `ruch ${sub("m", "1")} →`, "ok", "start", 11),
    ].join(""),
  );
}

export function diagramWagonPendulum(id: string): string {
  return svgShell(
    id,
    "Schemat sił działających na ciężarek na nici w przyspieszającym wagonie",
    [
      `<rect x="52" y="28" width="316" height="154" fill="currentColor" fill-opacity="0.03" stroke="currentColor" stroke-width="1.6"/>`,
      circleObj(110, 194, 12, 0.14),
      circleObj(310, 194, 12, 0.14),
      groundHatch(30, 392, 206),
      line(226, 30, 226, 130, { dash: "4 4", width: 1.2, opacity: 0.55 }),
      line(226, 30, 178, 124, { width: 2 }),
      angleArc(226, 30, 34, 244, 270),
      label(214, 72, "α", "fg", "end", 12),
      circleObj(178, 124, 11, 0.18),
      label(178, 128, "m", "fg", "middle", 10),
      vec(id, 178, 124, 204, 72, "accent"),
      label(190, 82, "S", "accent", "end", 12),
      vec(id, 178, 124, 178, 174, "warn"),
      label(190, 170, "mg", "warn", "start", 12),
      vec(id, 178, 124, 114, 124, "danger"),
      label(116, 116, `${sub("F", "b")} = ma`, "danger", "middle", 11),
      vec(id, 278, 148, 346, 148, "ok", 2.2),
      label(312, 139, "a (wagon)", "ok", "middle", 11),
    ].join(""),
  );
}
