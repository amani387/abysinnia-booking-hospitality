import type { FloorArea, FloorFeature, FloorPlan, RoomStatus, TableLayout } from '@ethiopia-booking/api-types';
import { badRequest } from './errors.js';

type SpotKind = TableLayout['kind'];
type SpotShape = TableLayout['shape'];

/** Shapes each kind may use, and how many guests it may hold. Mirrors rooms_layout_shape_check. */
const KIND_RULES: Record<SpotKind, { shapes: ReadonlySet<SpotShape>; maxSeats: number }> = {
  table: { shapes: new Set<SpotShape>(['square', 'rect', 'round']), maxSeats: 12 },
  bed: { shapes: new Set<SpotShape>(['single', 'double']), maxSeats: 2 },
};

const AREA_MAX = 60;

export type FloorScene = 'svg' | 'isometric';

export function readScene(value: unknown): FloorScene {
  return value === 'isometric' ? 'isometric' : 'svg';
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

export function readLayout(value: unknown): TableLayout | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  const x = finiteNumber(row.x);
  const z = finiteNumber(row.z);
  const seats = finiteNumber(row.seats);
  if (x === null || z === null || seats === null) return undefined;
  // Layouts saved before beds existed have no kind; they are tables.
  const kind = row.kind === undefined || row.kind === null ? 'table' : row.kind;
  if (kind !== 'table' && kind !== 'bed') return undefined;
  const rules = KIND_RULES[kind];
  if (typeof row.shape !== 'string' || !rules.shapes.has(row.shape as SpotShape)) return undefined;
  if (!Number.isInteger(seats) || seats < 1 || seats > rules.maxSeats) return undefined;
  const area = typeof row.area === 'string' ? row.area.trim().slice(0, AREA_MAX) : '';
  const floor = readFloorIndex(row.floor);
  const blockedFrom = readDay(row.blockedFrom);
  const blockedUntil = readDay(row.blockedUntil);
  const blocked = blockedFrom && blockedUntil && blockedUntil >= blockedFrom;
  return {
    kind,
    ...(area ? { area } : {}),
    x,
    z,
    rotation: finiteNumber(row.rotation) ?? 0,
    shape: row.shape as SpotShape,
    seats,
    ...(floor ? { floor } : {}),
    ...(blocked ? { blockedFrom, blockedUntil } : {}),
  };
}

function readFloorIndex(value: unknown): number {
  const n = finiteNumber(value);
  return n === null ? 0 : Math.min(9, Math.max(0, Math.round(n)));
}

function readDay(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

/** True when a maintenance block on the layout overlaps [start, end). Days are whole calendar days (UTC). */
export function blockedDuring(layout: TableLayout | undefined, start: string, end: string): boolean {
  if (!layout?.blockedFrom || !layout.blockedUntil) return false;
  const from = Date.parse(`${layout.blockedFrom}T00:00:00Z`);
  const until = Date.parse(`${layout.blockedUntil}T00:00:00Z`) + 86_400_000;
  return from < Date.parse(end) && until > Date.parse(start);
}

const AREA_TYPES = new Set(['room', 'hall', 'terrace', 'vip', 'bar', 'common']);
const FEATURE_TYPES = new Set(['door', 'window', 'reception', 'stairs', 'kitchen', 'restroom', 'plant']);

function shortText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export type FloorExtras = { floors: string[]; areas: FloorArea[]; features: FloorFeature[] };

/** Builder data (floors, walled areas, fixed features), cleaned of anything malformed. */
export function readExtras(value: unknown): FloorExtras {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const floors = (Array.isArray(raw.floors) ? raw.floors : [])
    .map((f) => shortText(f, 40))
    .filter(Boolean)
    .slice(0, 10);
  const areas: FloorArea[] = [];
  for (const item of Array.isArray(raw.areas) ? raw.areas.slice(0, 200) : []) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const [x, z, width, depth] = [finiteNumber(a.x), finiteNumber(a.z), finiteNumber(a.width), finiteNumber(a.depth)];
    const id = shortText(a.id, 60);
    const name = shortText(a.name, 60);
    if (!id || !name || x === null || z === null || !width || !depth || width <= 0 || depth <= 0) continue;
    const type = AREA_TYPES.has(String(a.type)) ? (a.type as FloorArea['type']) : 'room';
    const label = shortText(a.label, 30);
    const floor = readFloorIndex(a.floor);
    areas.push({ id, name, type, ...(label ? { label } : {}), ...(floor ? { floor } : {}), x, z, width, depth });
  }
  const features: FloorFeature[] = [];
  for (const item of Array.isArray(raw.features) ? raw.features.slice(0, 300) : []) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const [x, z] = [finiteNumber(f.x), finiteNumber(f.z)];
    const id = shortText(f.id, 60);
    if (!id || x === null || z === null || !FEATURE_TYPES.has(String(f.type))) continue;
    const floor = readFloorIndex(f.floor);
    features.push({ id, type: f.type as FloorFeature['type'], x, z, rotation: finiteNumber(f.rotation) ?? 0, ...(floor ? { floor } : {}) });
  }
  return { floors, areas, features };
}

export function layoutForWrite(value: unknown, spotName: string): TableLayout {
  const layout = readLayout(value);
  if (!layout) {
    throw badRequest(
      `${spotName} needs a layout with x, z, shape, and seats: a table is square, rect, or round with 1-12 seats; a bed is single or double for 1-2 guests`,
    );
  }
  return layout;
}

export function attachLayout(value: unknown): Pick<RoomStatus, 'layout'> | Record<string, never> {
  const layout = readLayout(value);
  return layout ? { layout } : {};
}

export function readMeters(value: unknown): number | undefined {
  const meters = finiteNumber(value);
  return meters === null ? undefined : meters;
}

export function mapFloorPlan(
  plan: {
    id: string;
    svg_content: string;
    scene?: unknown;
    width_m?: unknown;
    depth_m?: unknown;
    extras?: unknown;
    version?: unknown;
  },
  rooms: RoomStatus[],
): FloorPlan {
  const width = readMeters(plan.width_m);
  const depth = readMeters(plan.depth_m);
  const extras = readExtras(plan.extras);
  return {
    planId: plan.id,
    scene: readScene(plan.scene),
    ...(width === undefined ? {} : { width }),
    ...(depth === undefined ? {} : { depth }),
    svgContent: plan.svg_content,
    floors: extras.floors,
    areas: extras.areas,
    features: extras.features,
    version: readMeters(plan.version) ?? 1,
    rooms,
  };
}
