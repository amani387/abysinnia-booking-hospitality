import type { RoomStatus, TableLayout } from '@ethiopia-booking/api-types';
import { maxSeats, spotFootprint, spotKind, type BedShape, type SpotKind, type TableShape } from './tableLayout';

/** One bookable table or bed while the merchant edits the floor. */
export type EditableSpot = {
  zoneId: string;
  name: string;
  price: number;
  amenities: string[];
  isActive: boolean;
  layout: TableLayout;
};

export type FloorDraft = {
  width: number;
  depth: number;
  spots: EditableSpot[];
};

export type TemplateId = 'cafe' | 'restaurant' | 'guesthouse' | 'hotel' | 'dorm' | 'empty';

export type FloorTemplate = {
  id: TemplateId;
  /** Which property category the template is offered to. */
  category: 'dine' | 'stay';
  build: (price: number) => FloorDraft;
};

export const FLOOR_MIN = 4;
export const FLOOR_MAX = 40;
const GRID = 0.1;

export function newZoneId(kind: SpotKind): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${kind}-${random}`;
}

export function snap(value: number): number {
  return Math.round(value / GRID) * GRID;
}

/** Keeps a spot's center far enough from the walls that its footprint stays on the floor. */
export function clampToFloor(layout: TableLayout, width: number, depth: number): { x: number; z: number } {
  const foot = spotFootprint(layout);
  const reach = Math.max(foot.width, foot.depth) / 2;
  const maxX = Math.max(0, width / 2 - reach);
  const maxZ = Math.max(0, depth / 2 - reach);
  return {
    x: snap(Math.min(maxX, Math.max(-maxX, layout.x))),
    z: snap(Math.min(maxZ, Math.max(-maxZ, layout.z))),
  };
}

export function tableLayout(shape: TableShape, seats: number, x: number, z: number, area?: string): TableLayout {
  return { kind: 'table', shape, seats, x, z, rotation: 0, ...(area ? { area } : {}) };
}

export function bedLayout(shape: BedShape, x: number, z: number, area: string): TableLayout {
  return { kind: 'bed', shape, seats: shape === 'double' ? 2 : 1, x, z, rotation: 0, area };
}

function spot(name: string, price: number, layout: TableLayout): EditableSpot {
  return { zoneId: newZoneId(spotKind(layout)), name, price, amenities: [], isActive: true, layout };
}

/** Lays tables out on a grid of `cols` x `rows`, centered on the floor. */
function tableGrid(
  price: number,
  cols: number,
  rows: number,
  gapX: number,
  gapZ: number,
  pick: (index: number) => { shape: TableShape; seats: number },
): EditableSpot[] {
  const spots: EditableSpot[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const index = row * cols + col;
      const { shape, seats } = pick(index);
      const x = snap((col - (cols - 1) / 2) * gapX);
      const z = snap((row - (rows - 1) / 2) * gapZ);
      // Bigger tables cost more: the template price is per 4 seats.
      const tablePrice = Math.round((price * seats) / 4 / 50) * 50 || price;
      spots.push(spot(`T${index + 1}`, tablePrice, tableLayout(shape, seats, x, z)));
    }
  }
  return spots;
}

/**
 * Lays rooms out on a grid. Each room is an area holding its beds side by side, headboards to the
 * back. Bed names read "Room 101" for a one-bed room and "Room 101 · Bed 2" otherwise.
 */
function roomGrid(price: number, rooms: Array<{ number: string; beds: BedShape[] }>, cols: number): FloorDraft {
  const cellW = 3.6;
  const cellD = 3.2;
  const rows = Math.ceil(rooms.length / cols);
  const spots: EditableSpot[] = [];
  rooms.forEach((room, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cx = (col - (cols - 1) / 2) * cellW;
    const cz = (row - (rows - 1) / 2) * cellD;
    const area = `Room ${room.number}`;
    const widths = room.beds.map((shape) => (shape === 'double' ? 1.6 : 0.95));
    const total = widths.reduce((sum, width) => sum + width, 0) + (room.beds.length - 1) * 0.5;
    let cursor = cx - total / 2;
    room.beds.forEach((shape, bedIndex) => {
      const x = snap(cursor + widths[bedIndex] / 2);
      cursor += widths[bedIndex] + 0.5;
      const name = room.beds.length === 1 ? area : `${area} · Bed ${bedIndex + 1}`;
      const bedPrice = shape === 'double' ? price : Math.round((price * 0.6) / 50) * 50 || price;
      spots.push(spot(name, bedPrice, bedLayout(shape, x, snap(cz), area)));
    });
  });
  return { width: cols * cellW + 1, depth: rows * cellD + 1, spots };
}

export const FLOOR_TEMPLATES: FloorTemplate[] = [
  {
    id: 'cafe',
    category: 'dine',
    build: (price) => ({
      width: 9,
      depth: 6,
      spots: tableGrid(price, 3, 2, 2.6, 2.6, (i) => (i % 3 === 1 ? { shape: 'round', seats: 2 } : { shape: 'square', seats: 4 })),
    }),
  },
  {
    id: 'restaurant',
    category: 'dine',
    build: (price) => ({
      width: 14,
      depth: 9,
      spots: tableGrid(price, 4, 3, 3.1, 2.8, (i) => {
        if (i % 4 === 0) return { shape: 'rect', seats: 6 };
        if (i % 4 === 3) return { shape: 'round', seats: 2 };
        return { shape: 'square', seats: 4 };
      }),
    }),
  },
  {
    id: 'guesthouse',
    category: 'stay',
    build: (price) =>
      roomGrid(price, ['1', '2', '3', '4'].map((number) => ({ number, beds: ['double'] as BedShape[] })), 2),
  },
  {
    id: 'hotel',
    category: 'stay',
    build: (price) =>
      roomGrid(
        price,
        ['101', '102', '103', '104', '105', '106'].map((number, i) => ({
          number,
          beds: (i % 2 === 0 ? ['double'] : ['single', 'single']) as BedShape[],
        })),
        3,
      ),
  },
  {
    id: 'dorm',
    category: 'stay',
    build: (price) => {
      const draft = roomGrid(price, [{ number: 'Dorm', beds: ['single', 'single', 'single', 'single'] }], 1);
      draft.spots.forEach((s) => {
        s.price = price;
      });
      return { ...draft, width: Math.max(draft.width, 8), depth: Math.max(draft.depth, 5) };
    },
  },
  { id: 'empty', category: 'dine', build: () => ({ width: 10, depth: 7, spots: [] }) },
];

export function templatesFor(category: string | undefined): FloorTemplate[] {
  const target = category === 'dine' ? 'dine' : 'stay';
  return FLOOR_TEMPLATES.filter((template) => template.id === 'empty' || template.category === target);
}

/** Names the next table "T<n>" after the highest number already used. */
export function nextTableName(spots: EditableSpot[]): string {
  const used = spots
    .map((s) => /^T(\d+)$/.exec(s.name)?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number);
  return `T${(used.length ? Math.max(...used) : 0) + 1}`;
}

/** Finds a free point for a new spot: the first grid cell, scanning from the front-left, that overlaps nothing. */
export function freePosition(layout: TableLayout, spots: EditableSpot[], width: number, depth: number): { x: number; z: number } {
  const foot = spotFootprint(layout);
  const half = Math.max(foot.width, foot.depth) / 2;
  for (let z = -depth / 2 + half; z <= depth / 2 - half; z += 0.5) {
    for (let x = -width / 2 + half; x <= width / 2 - half; x += 0.5) {
      const clear = spots.every((other) => {
        const otherFoot = spotFootprint(other.layout);
        const otherHalf = Math.max(otherFoot.width, otherFoot.depth) / 2;
        return Math.abs(other.layout.x - x) >= half + otherHalf || Math.abs(other.layout.z - z) >= half + otherHalf;
      });
      if (clear) return { x: snap(x), z: snap(z) };
    }
  }
  return { x: 0, z: 0 };
}

/** Clamps seats to what the kind allows, e.g. after a table turns into a bed. */
export function fitSeats(layout: TableLayout): TableLayout {
  const limit = maxSeats(spotKind(layout));
  const seats = Math.min(limit, Math.max(1, Math.round(layout.seats)));
  return { ...layout, seats };
}

/** Converts the property's saved rooms into editable spots, keeping each room's zoneId so bookings stay attached. */
export function spotsFromRooms(rooms: RoomStatus[]): EditableSpot[] {
  return rooms
    .filter((room) => room.zoneId && room.layout)
    .map((room) => ({
      zoneId: room.zoneId!,
      name: room.name ?? room.zoneId!,
      price: room.price ?? 0,
      amenities: room.amenities ?? [],
      isActive: room.status !== 'offline',
      layout: { ...room.layout!, kind: spotKind(room.layout) },
    }));
}

/**
 * Places rooms from an older SVG floor (which have no layout) as one double bed each, on a grid.
 * Their zoneIds are kept, so existing bookings stay attached after the first 3D save.
 */
export function spotsFromSvgRooms(rooms: RoomStatus[]): FloorDraft {
  const legacy = rooms.filter((room) => room.zoneId && !room.layout);
  const cols = Math.max(1, Math.ceil(Math.sqrt(legacy.length)));
  const draft = roomGrid(0, legacy.map((room) => ({ number: room.name ?? room.zoneId!, beds: ['double'] })), cols);
  draft.spots.forEach((s, index) => {
    const room = legacy[index];
    const area = room.name ?? room.zoneId!;
    s.zoneId = room.zoneId!;
    s.name = area;
    s.price = room.price ?? 0;
    s.amenities = room.amenities ?? [];
    s.isActive = room.status !== 'offline';
    s.layout = { ...s.layout, area, seats: Math.min(2, Math.max(1, room.capacity ?? 2)) };
  });
  return draft;
}
