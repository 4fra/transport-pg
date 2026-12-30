export type GeoLineStyle = "thin" | "bold" | "dashed" | "aux" | "slope";

export type GeoPrimitive =
  | {
      kind: "axis";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      label: string;
      lx?: number;
      ly?: number;
    }
  | {
      kind: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      style: GeoLineStyle;
      arrow?: boolean;
      label?: string;
      lx?: number;
      ly?: number;
    }
  | {
      kind: "arc";
      cx: number;
      cy: number;
      r: number;
      a1?: number;
      a2?: number;
      style?: "thin" | "aux" | "bold";
      markCenter?: boolean;
    }
  | {
      kind: "poly";
      pts: [number, number][];
      style: "bold" | "thin" | "fill" | "dashed";
    }
  | {
      kind: "pt";
      x: number;
      y: number;
      label: string;
      dx?: number;
      dy?: number;
    }
  | {
      kind: "rightAngle";
      x: number;
      y: number;
      angleDeg: number;
    }
  | {
      kind: "note";
      x: number;
      y: number;
      text: string;
      muted?: boolean;
    };

export interface GeoMoveZero {
  prompt: string;
  options: string[];
  correctIndex: number;
  why: string;
}

export interface GeoStep {
  title: string;
  action: string;
  tool: string;
  pitfall?: string;
  primitives: GeoPrimitive[];
}

export type GeoFamily =
  | "monge-transform"
  | "sections-intersections"
  | "marked-projections"
  | "earthworks";

export interface GeoConstruction {
  id: string;
  family: GeoFamily;
  familyLabel: string;
  tier: "S" | "A";
  title: string;
  estMin: number;
  givenSummary: string;
  moveZero: GeoMoveZero;
  steps: GeoStep[];
}

export interface GeoVisualCard {
  id: string;
  category: string;
  prompt: string;
  frontPrimitives: GeoPrimitive[];
  answerRule: string;
  backPrimitives: GeoPrimitive[];
}
