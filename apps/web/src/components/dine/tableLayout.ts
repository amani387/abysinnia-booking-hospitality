import type { TableLayout } from '@ethiopia-booking/api-types';

export type ChairSlot = {
  x: number;
  z: number;
  /** Radians. The chair faces the table. */
  yaw: number;
};

export function chairSlots(layout: Pick<TableLayout, 'shape' | 'seats'>): ChairSlot[] {
  const count = Math.min(12, Math.max(1, Math.round(layout.seats)));
  if (layout.shape === 'round') {
    const radius = 0.62 + Math.max(0, count - 4) * 0.04;
    return Array.from({ length: count }, (_, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      return { x, z, yaw: Math.atan2(-x, -z) };
    });
  }

  if (layout.shape === 'rect') {
    const near = Math.ceil(count / 2);
    const far = count - near;
    const length = Math.max(1.5, Math.max(near, far) * 0.5);
    return [
      ...sideSlots(near, length, 0.78, 0),
      ...sideSlots(far, length, -0.78, Math.PI),
    ];
  }

  const square: ChairSlot[] = [
    { x: 0, z: 0.72, yaw: Math.PI },
    { x: 0.72, z: 0, yaw: -Math.PI / 2 },
    { x: 0, z: -0.72, yaw: 0 },
    { x: -0.72, z: 0, yaw: Math.PI / 2 },
  ];
  return square.slice(0, count);
}

function sideSlots(count: number, length: number, z: number, yaw: number): ChairSlot[] {
  if (count <= 0) return [];
  const span = length - 0.55;
  return Array.from({ length: count }, (_, index) => {
    const x = count === 1 ? 0 : -span / 2 + (index * span) / (count - 1);
    return { x, z, yaw };
  });
}

export type SpotKind = TableLayout['kind'];
export type TableShape = 'square' | 'rect' | 'round';
export type BedShape = 'single' | 'double';

export const TABLE_SHAPES: TableShape[] = ['square', 'rect', 'round'];
export const BED_SHAPES: BedShape[] = ['single', 'double'];

/** Layouts saved before beds existed have no kind; they are tables. */
export function spotKind(layout: Pick<TableLayout, 'kind'> | undefined): SpotKind {
  return layout?.kind === 'bed' ? 'bed' : 'table';
}

export function maxSeats(kind: SpotKind): number {
  return kind === 'bed' ? 2 : 12;
}

/**
 * Where the area is already shown (a floor patch, a list heading), "Room 101 · Bed 2" reads "Bed 2".
 * A spot named exactly after its area keeps its full name.
 */
export function shortName(name: string, area: string | undefined): string {
  const prefix = area?.trim();
  if (!prefix || !name.startsWith(prefix)) return name;
  const rest = name.slice(prefix.length).replace(/^[\s·:,\-–]+/, '');
  return rest || name;
}

/** Bed frame size in meters: width across, depth from headboard to foot. */
export function bedSize(shape: TableLayout['shape']): { width: number; depth: number } {
  return shape === 'double' ? { width: 1.6, depth: 2.05 } : { width: 0.95, depth: 2.05 };
}

/** The floor a spot takes up, chairs included, before rotation. */
export function spotFootprint(layout: Pick<TableLayout, 'kind' | 'shape' | 'seats'>): { width: number; depth: number } {
  if (spotKind(layout) === 'bed') return bedSize(layout.shape);
  const size = tableSize(layout);
  return { width: size.width + 0.9, depth: size.depth + 0.9 };
}

export function tableSize(layout: Pick<TableLayout, 'shape' | 'seats'>): { width: number; depth: number; radius: number } {
  if (layout.shape === 'round') {
    const radius = 0.38 + Math.max(0, layout.seats - 2) * 0.03;
    return { width: radius * 2, depth: radius * 2, radius };
  }
  if (layout.shape === 'rect') {
    const perSide = Math.max(1, Math.ceil(layout.seats / 2));
    return { width: Math.max(1.55, perSide * 0.52), depth: 0.82, radius: 0 };
  }
  return { width: 0.9, depth: 0.9, radius: 0 };
}
