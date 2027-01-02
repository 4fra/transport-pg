import {
  diagramPulleyTableHang,
  diagramRampPullUp,
  diagramRampSlideDown,
  diagramTwoBlocksFlat,
  diagramWagonPendulum,
} from "./_diagramsMechanics.js";
import {
  diagramCarBankedTurn,
  diagramCollisionWagons,
  diagramFallingMassCylinder,
  diagramLadderWall,
  diagramRollingRamp,
} from "./_diagramsRotation.js";

const REGISTRY: Record<string, (id: string) => string> = {
  "ramp-pull-up": diagramRampPullUp,
  "ramp-slide-down": diagramRampSlideDown,
  "two-blocks-flat": diagramTwoBlocksFlat,
  "pulley-table-hang": diagramPulleyTableHang,
  "wagon-pendulum": diagramWagonPendulum,
  "car-banked-turn": diagramCarBankedTurn,
  "rolling-ramp": diagramRollingRamp,
  "falling-mass-cylinder": diagramFallingMassCylinder,
  "ladder-wall": diagramLadderWall,
  "collision-wagons": diagramCollisionWagons,
};

export const PHYSICS_DIAGRAM_IDS = Object.keys(REGISTRY);

export function hasPhysicsDiagram(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(REGISTRY, id);
}

export function renderPhysicsDiagram(id: string, uniquePrefix?: string): string {
  const fn = REGISTRY[id];
  if (!fn) return "";
  return fn(uniquePrefix ?? `fbd-${id}`);
}
