import {
  angleArc,
  axis,
  circleObj,
  groundHatch,
  label,
  line,
  poly,
  rectBox,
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
  // Ramp angle approx 24.0 deg (rise 125 / run 280)
  const box = `<g transform="translate(210 118) rotate(-24.06)">
    <rect x="-28" y="-34" width="56" height="34" fill="currentColor" fill-opacity="0.11" stroke="currentColor" stroke-width="1.8"/>
    ${label(0, -13, "m", "fg", "middle", 12)}
  </g>`;
  // Center of mass of box (210,118) shifted along ramp normal (-sin24, -cos24)*17 => (203, 102)
  const cx = 203;
  const cy = 102;
  const axes = [
    axis(id, cx, cy, cx + 82, cy - 37, "x", cx + 88, cy - 39),
    axis(id, cx, cy, cx - 28, cy - 62, "y", cx - 32, cy - 68),
  ].join("");
  // Normal N, weight mg, components mg cos a, mg sin a
  const forces = [
    vec(id, cx, cy, cx - 22, cy - 50, "accent"),
    label(cx - 32, cy - 42, "N", "accent", "end", 12),
    vec(id, cx, cy, cx, cy + 72, "warn"),
    label(cx + 12, cy + 78, "mg", "warn", "start", 12),
    line(cx, cy + 72, cx + 27, cy + 60, { tone: "warn", dash: "4 3", width: 1.2, opacity: 0.75 }),
    line(cx, cy + 72, cx - 27, cy + 12, { tone: "warn", dash: "4 3", width: 1.2, opacity: 0.75 }),
    vec(id, cx, cy, cx + 27, cy + 60, "warn", 1.5),
    label(cx + 34, cy + 64, "mg cosα", "warn", "start", 10),
    vec(id, cx, cy, cx - 27, cy + 12, "warn", 1.5),
    label(cx - 42, cy + 15, "mg sinα", "warn", "end", 10),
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
        vec(id, cx + 22, cy - 10, cx + 76, cy - 34, "ok", 2.4),
        label(cx + 68, cy - 44, "F", "ok", "middle", 13),
        vec(id, cx, cy + 12, cx - 50, cy + 34, "danger"),
        label(cx - 56, cy + 44, "T_k", "danger", "end", 12),
        label(346, 30, "v0, ruch w górę", "ok", "end", 11),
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
      vec(id, cx, cy, cx + 48, cy - 22, "danger"),
      label(cx + 50, cy - 28, "T_k", "danger", "start", 12),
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
      axis(id, 46, 192, 160, 192, "x", 168, 195),
      rectBox(80, 114, 62, 38, { text: "m1" }),
      rectBox(206, 108, 72, 44, { text: "m2" }),
      line(142, 133, 206, 133, { width: 2 }),
      // Tensions S
      vec(id, 142, 133, 174, 133, "accent"),
      label(162, 124, "S", "accent", "middle", 11),
      vec(id, 206, 133, 176, 133, "accent"),
      label(189, 124, "S", "accent", "middle", 11),
      // Pull force F
      vec(id, 278, 130, 348, 130, "ok", 2.4),
      label(334, 120, "F", "ok", "middle", 13),
      // Weights and normals
      vec(id, 111, 114, 111, 66, "accent"),
      label(111, 58, "N1", "accent", "middle", 11),
      vec(id, 111, 152, 111, 192, "warn"),
      label(111, 206, "m1 g", "warn", "middle", 11),
      vec(id, 242, 108, 242, 60, "accent"),
      label(242, 52, "N2", "accent", "middle", 11),
      vec(id, 242, 152, 242, 192, "warn"),
      label(242, 206, "m2 g", "warn", "middle", 11),
      // Friction
      vec(id, 80, 150, 42, 150, "danger"),
      label(44, 140, "T1", "danger", "middle", 11),
      vec(id, 206, 150, 172, 150, "danger"),
      label(178, 170, "T2", "danger", "middle", 11),
      // Acceleration arrow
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
      rectBox(112, 64, 62, 40, { text: "m1" }),
      rectBox(298, 132, 40, 40, { text: "m2" }),
      vec(id, 143, 64, 143, 24, "accent"),
      label(153, 30, "N", "accent", "start", 11),
      vec(id, 143, 104, 143, 148, "warn"),
      label(143, 162, "m1 g", "warn", "middle", 11),
      vec(id, 112, 100, 66, 100, "danger"),
      label(78, 92, "T_k", "danger", "middle", 11),
      vec(id, 174, 70, 224, 70, "accent"),
      label(210, 62, "S", "accent", "middle", 11),
      vec(id, 318, 132, 318, 98, "accent"),
      label(330, 112, "S", "accent", "start", 11),
      vec(id, 318, 172, 318, 208, "warn"),
      label(330, 204, "m2 g", "warn", "start", 11),
      vec(id, 358, 132, 358, 176, "ok", 2),
      label(369, 158, "a", "ok", "start", 12),
      label(62, 26, "ruch m1 ->", "ok", "start", 11),
    ].join(""),
  );
}

export function diagramWagonPendulum(id: string): string {
  return svgShell(
    id,
    "Schemat sił działających na ciężarek na nici w przyspieszającym wagonie",
    [
      // Wagon frame
      `<rect x="52" y="28" width="316" height="154" fill="currentColor" fill-opacity="0.03" stroke="currentColor" stroke-width="1.6"/>`,
      circleObj(110, 194, 12, 0.14),
      circleObj(310, 194, 12, 0.14),
      groundHatch(30, 392, 206),
      // Vertical dashed reference + string at angle alpha
      line(226, 30, 226, 130, { dash: "4 4", width: 1.2, opacity: 0.55 }),
      line(226, 30, 178, 124, { width: 2 }),
      angleArc(226, 30, 34, 244, 270),
      label(214, 72, "α", "fg", "end", 12),
      circleObj(178, 124, 11, 0.18),
      label(178, 128, "m", "fg", "middle", 10),
      // Forces on mass
      vec(id, 178, 124, 204, 72, "accent"),
      label(190, 82, "S", "accent", "end", 12),
      vec(id, 178, 124, 178, 174, "warn"),
      label(190, 170, "mg", "warn", "start", 12),
      vec(id, 178, 124, 114, 124, "danger"),
      label(116, 116, "F_b = ma", "danger", "middle", 11),
      // Wagon acceleration
      vec(id, 278, 148, 346, 148, "ok", 2.2),
      label(312, 139, "a (wagon)", "ok", "middle", 11),
    ].join(""),
  );
}
