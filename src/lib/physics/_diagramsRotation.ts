import {
  angleArc,
  arcArrow,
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

export function diagramCarBankedTurn(id: string): string {
  return svgShell(
    id,
    "Schemat sił działających na pojazd jadący po zakręcie",
    [
      // Banked surface + dashed horizontal
      line(70, 178, 355, 178, { dash: "4 4", width: 1.2, opacity: 0.55 }),
      poly("85,178 345,178 345,98", { fill: "currentColor", fillOpacity: 0.06, width: 1.9 }),
      angleArc(85, 178, 44, 0, 17),
      label(140, 171, "α", "fg", "start", 12),
      // Car body tilted -17 deg
      `<g transform="translate(226 135) rotate(-17.1)">
        <rect x="-32" y="-28" width="64" height="24" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/>
        <circle cx="-18" cy="-4" r="5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="18" cy="-4" r="5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5"/>
      </g>`,
      // Forces
      vec(id, 220, 120, 200, 56, "accent"),
      label(190, 62, "N", "accent", "end", 12),
      vec(id, 220, 120, 220, 194, "warn"),
      label(232, 192, "mg", "warn", "start", 12),
      vec(id, 220, 126, 162, 144, "danger"),
      label(156, 134, "T_s", "danger", "end", 12),
      // Radius direction toward center (left)
      vec(id, 135, 84, 62, 84, "ok", 2.0),
      label(98, 76, "do środka (R)", "ok", "middle", 11),
      axis(id, 220, 120, 118, 120, "r", 110, 118),
    ].join(""),
  );
}

export function diagramRollingRamp(id: string): string {
  return svgShell(
    id,
    "Schemat sił dla pełnego walca staczającego się bez poślizgu po rampie",
    [
      poly("65,180 355,180 355,55", { fill: "currentColor", fillOpacity: 0.06, width: 1.9 }),
      groundHatch(40, 380, 180),
      angleArc(65, 180, 40, 0, 23),
      label(116, 172, "α", "fg", "start", 12),
      // Cylinder resting on ramp at tangent (224,111), normal offset 28 => center (213, 86)
      circleObj(213, 86, 28, 0.12),
      line(213, 86, 224, 111, { dash: "3 3", width: 1.3 }),
      label(228, 99, "R", "fg", "start", 11),
      // Forces
      vec(id, 213, 86, 213, 158, "warn"),
      label(225, 156, "mg", "warn", "start", 12),
      vec(id, 224, 111, 200, 56, "accent"),
      label(190, 62, "N", "accent", "end", 12),
      vec(id, 224, 111, 284, 85, "danger"),
      label(284, 78, "T_s", "danger", "start", 12),
      // Linear acceleration a down the ramp + angular acceleration arc epsilon (CCW)
      vec(id, 172, 108, 120, 130, "ok", 2.1),
      label(144, 106, "a", "ok", "middle", 12),
      arcArrow(id, "M 201 52 A 36 36 0 0 0 176 80", "ok"),
      label(172, 50, "ε", "ok", "end", 12),
    ].join(""),
  );
}

export function diagramFallingMassCylinder(id: string): string {
  return svgShell(
    id,
    "Schemat sił dla ciężarka opadającego na nici nawiniętej na walec",
    [
      // Support stand + cylinder
      line(180, 32, 180, 86, { width: 2.2 }),
      line(156, 32, 204, 32, { width: 2.2 }),
      circleObj(180, 86, 40, 0.12),
      `<circle cx="180" cy="86" r="3" fill="currentColor"/>`,
      line(180, 86, 220, 86, { dash: "3 3", width: 1.3 }),
      label(200, 80, "R", "fg", "middle", 11),
      label(132, 52, "M, I", "fg", "end", 11),
      // String and hanging mass m
      line(220, 86, 220, 146, { width: 1.9 }),
      rectBox(200, 146, 40, 34, { text: "m" }),
      // Forces on string / mass
      vec(id, 220, 86, 220, 124, "accent"),
      label(231, 108, "S", "accent", "start", 12),
      vec(id, 220, 146, 220, 114, "accent"),
      vec(id, 220, 180, 220, 212, "warn"),
      label(232, 208, "mg", "warn", "start", 12),
      // Motion arrows
      vec(id, 272, 142, 272, 186, "ok", 2.0),
      label(284, 168, "a", "ok", "start", 12),
      arcArrow(id, "M 188 38 A 48 48 0 0 1 228 72", "ok"),
      label(234, 48, "ε", "ok", "start", 12),
    ].join(""),
  );
}

export function diagramLadderWall(id: string): string {
  return svgShell(
    id,
    "Schemat sił działających na jednorodną drabinę opartą o gładką ścianę i szorstką podłogę",
    [
      // Wall + floor
      line(108, 22, 108, 186, { width: 2.4 }),
      groundHatch(88, 340, 186),
      // Ladder from (108,46) to (268,186)
      line(108, 46, 268, 186, { width: 4.5, tone: "fg" }),
      angleArc(268, 186, 36, 138, 180),
      label(224, 178, "α", "fg", "end", 12),
      label(208, 104, "L/2", "fg", "start", 11),
      // Weight mg at midpoint (188,116)
      vec(id, 188, 116, 188, 174, "warn"),
      label(198, 166, "mg", "warn", "start", 12),
      // Smooth wall reaction N2
      vec(id, 108, 46, 164, 46, "accent"),
      label(150, 38, "N2", "accent", "middle", 12),
      // Floor normal N1 and static friction Ts
      vec(id, 268, 186, 268, 128, "accent"),
      label(280, 140, "N1", "accent", "start", 12),
      vec(id, 268, 186, 210, 186, "danger"),
      label(238, 206, "T_s", "danger", "middle", 12),
      label(96, 110, "ściana", "fg", "end", 10),
      label(96, 123, "gładka", "fg", "end", 10),
    ].join(""),
  );
}

export function diagramCollisionWagons(id: string): string {
  return svgShell(
    id,
    "Schemat prędkości dwóch wagonów jadących naprzeciw siebie przed sprzęgnięciem",
    [
      groundHatch(30, 390, 162),
      axis(id, 46, 198, 368, 198, "x (+)", 382, 201),
      // Wagon 1
      rectBox(68, 104, 86, 46, { text: "m1" }),
      circleObj(88, 156, 7, 0.2),
      circleObj(134, 156, 7, 0.2),
      vec(id, 111, 86, 174, 86, "ok", 2.3),
      label(142, 76, "v1", "ok", "middle", 13),
      // Wagon 2
      rectBox(256, 98, 96, 52, { text: "m2" }),
      circleObj(278, 156, 7, 0.2),
      circleObj(330, 156, 7, 0.2),
      vec(id, 304, 80, 236, 80, "danger", 2.3),
      label(270, 70, "v2", "danger", "middle", 13),
      label(208, 128, "-> <-", "fg", "middle", 13),
      label(208, 42, "Układ izolowany: p_przed = p_po", "accent", "middle", 11),
    ].join(""),
  );
}
