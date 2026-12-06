import type {
  FloorArea,
  FloorFeature,
  FloorPlanUpsertRequest,
  MerchantPropertyDetail,
  RoomStatus,
  TableLayout,
} from '@ethiopia-booking/api-types';
import { newZoneId, spotsFromRooms, spotsFromSvgRooms, type EditableSpot } from '@/components/dine/floorTemplates';
import { bedSize, spotFootprint, spotKind } from '@/components/dine/tableLayout';

/** Everything the builder edits. Coordinates are meters from the floor center; +z is toward the back (up on screen). */
export type Builder = {
  width: number;
  depth: number;
  floors: string[];
  areas: FloorArea[];
  features: FloorFeature[];
  spots: EditableSpot[];
};

export type AreaType = NonNullable<FloorArea['type']>;
export type FeatureType = FloorFeature['type'];

export type LibraryItem =
  | { group: 'areas'; id: string; icon: string; area: AreaType; size: [number, number] }
  | { group: 'spots'; id: string; icon: string; layout: Pick<TableLayout, 'kind' | 'shape' | 'seats'>; label?: string }
  | { group: 'features'; id: string; icon: string; feature: FeatureType };

export const LIBRARY: LibraryItem[] = [
  { group: 'areas', id: 'room', icon: 'bed', area: 'room', size: [5, 4] },
  { group: 'areas', id: 'hall', icon: 'restaurant', area: 'hall', size: [9, 6] },
  { group: 'areas', id: 'terrace', icon: 'deck', area: 'terrace', size: [6, 4] },
  { group: 'areas', id: 'vip', icon: 'workspace_premium', area: 'vip', size: [4.5, 4] },
  { group: 'areas', id: 'bar', icon: 'local_bar', area: 'bar', size: [5, 3] },
  { group: 'spots', id: 'single', icon: 'single_bed', layout: { kind: 'bed', shape: 'single', seats: 1 } },
  { group: 'spots', id: 'double', icon: 'bed', layout: { kind: 'bed', shape: 'double', seats: 2 } },
  { group: 'spots', id: 'table2', icon: 'table_restaurant', layout: { kind: 'table', shape: 'round', seats: 2 } },
  { group: 'spots', id: 'table4', icon: 'table_bar', layout: { kind: 'table', shape: 'square', seats: 4 } },
  { group: 'spots', id: 'table6', icon: 'dining', layout: { kind: 'table', shape: 'rect', seats: 6 } },
  { group: 'spots', id: 'booth', icon: 'weekend', layout: { kind: 'table', shape: 'rect', seats: 4 }, label: 'Booth' },
  { group: 'spots', id: 'sofa', icon: 'chair', layout: { kind: 'table', shape: 'rect', seats: 3 }, label: 'Sofa' },
  { group: 'features', id: 'door', icon: 'door_front', feature: 'door' },
  { group: 'features', id: 'window', icon: 'window', feature: 'window' },
  { group: 'features', id: 'reception', icon: 'desk', feature: 'reception' },
  { group: 'features', id: 'stairs', icon: 'stairs', feature: 'stairs' },
  { group: 'features', id: 'kitchen', icon: 'soup_kitchen', feature: 'kitchen' },
  { group: 'features', id: 'restroom', icon: 'wc', feature: 'restroom' },
  { group: 'features', id: 'plant', icon: 'potted_plant', feature: 'plant' },
];

export const FEATURE_ICONS: Record<FeatureType, string> = {
  door: 'door_front',
  window: 'window',
  reception: 'desk',
  stairs: 'stairs',
  kitchen: 'soup_kitchen',
  restroom: 'wc',
  plant: 'potted_plant',
};

export const AMENITIES = ['Wi-Fi', 'En-suite', 'Breakfast', 'Courtyard view', 'City view', 'Balcony', 'TV', 'Air conditioning', 'Window seat', 'Outdoor', 'Quiet corner', 'Power outlet'];

export const uid = (prefix: string) =>
  `${prefix}-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

export const snapTo = (value: number, step: number) => Math.round(value / step) * step;

/** Size a spot is drawn at in 2D: its real footprint, but never smaller than a readable card. */
export function spotBox(layout: Pick<TableLayout, 'kind' | 'shape' | 'seats'>): { width: number; depth: number } {
  const foot = spotKind(layout) === 'bed' ? bedSize(layout.shape) : spotFootprint(layout);
  return { width: Math.max(foot.width, 2.3), depth: Math.max(foot.depth, 1.75) };
}

export function floorOf(item: { floor?: number } | { layout: { floor?: number } }): number {
  return 'layout' in item ? (item.layout.floor ?? 0) : (item.floor ?? 0);
}

export function areaContains(area: FloorArea, x: number, z: number): boolean {
  return Math.abs(x - area.x) <= area.width / 2 && Math.abs(z - area.z) <= area.depth / 2;
}

/** The walled area a spot sits in on its floor, if any. */
export function areaAt(builder: Builder, floor: number, x: number, z: number): FloorArea | undefined {
  return builder.areas.find((a) => (a.floor ?? 0) === floor && areaContains(a, x, z));
}

export type Issue = { id: string; kind: 'price' | 'outside' | 'name'; zoneId: string; name: string };

export function findIssues(builder: Builder): Issue[] {
  const issues: Issue[] = [];
  for (const spot of builder.spots) {
    if (!spot.name.trim()) issues.push({ id: `name-${spot.zoneId}`, kind: 'name', zoneId: spot.zoneId, name: spot.name });
    if (!(spot.price > 0)) issues.push({ id: `price-${spot.zoneId}`, kind: 'price', zoneId: spot.zoneId, name: spot.name });
    // Floors drawn without any walls (older maps) have nothing to be outside of.
    const floor = spot.layout.floor ?? 0;
    const floorHasAreas = builder.areas.some((a) => (a.floor ?? 0) === floor);
    if (floorHasAreas && !areaAt(builder, floor, spot.layout.x, spot.layout.z)) {
      issues.push({ id: `out-${spot.zoneId}`, kind: 'outside', zoneId: spot.zoneId, name: spot.name });
    }
  }
  return issues;
}

/**
 * Older maps grouped spots by area name only. Give each named group a walled area around its spots so the
 * builder can draw it; nothing changes for guests.
 */
function areasFromSpots(spots: EditableSpot[]): FloorArea[] {
  const groups = new Map<string, EditableSpot[]>();
  for (const spot of spots) {
    const name = spot.layout.area?.trim();
    if (!name) continue;
    const key = `${spot.layout.floor ?? 0}::${name}`;
    groups.set(key, [...(groups.get(key) ?? []), spot]);
  }
  return [...groups.entries()].map(([key, members]) => {
    const [floor, name] = key.split('::');
    const xs = members.flatMap((s) => [s.layout.x - spotBox(s.layout).width / 2, s.layout.x + spotBox(s.layout).width / 2]);
    const zs = members.flatMap((s) => [s.layout.z - spotBox(s.layout).depth / 2, s.layout.z + spotBox(s.layout).depth / 2]);
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs) - 0.6, Math.max(...xs) + 0.6, Math.min(...zs) - 0.9, Math.max(...zs) + 0.6];
    return {
      id: uid('area'),
      name,
      type: members.some((m) => spotKind(m.layout) === 'bed') ? 'room' : 'hall',
      floor: Number(floor) || 0,
      x: snapTo((minX + maxX) / 2, 0.1),
      z: snapTo((minZ + maxZ) / 2, 0.1),
      width: snapTo(maxX - minX, 0.5),
      depth: snapTo(maxZ - minZ, 0.5),
    } satisfies FloorArea;
  });
}

function fromPlan(
  plan: { width?: number; depth?: number; floors?: string[]; areas?: FloorArea[]; features?: FloorFeature[] } | undefined,
  spots: EditableSpot[],
  defaultFloor: string,
): Builder {
  const areas = plan?.areas?.length ? plan.areas : areasFromSpots(spots);
  const highest = Math.max(0, ...spots.map((s) => s.layout.floor ?? 0), ...areas.map((a) => a.floor ?? 0));
  const floors = plan?.floors?.length ? [...plan.floors] : [defaultFloor];
  while (floors.length <= highest) floors.push(`Floor ${floors.length}`);
  return {
    width: plan?.width ?? 14,
    depth: plan?.depth ?? 10,
    floors,
    areas,
    features: plan?.features ?? [],
    spots,
  };
}

/** The published map. */
export function builderFromLive(property: MerchantPropertyDetail, defaultFloor: string): Builder | null {
  const plan = property.floorPlans?.[0];
  if (plan?.scene !== 'isometric') return null;
  return fromPlan(plan, spotsFromRooms(property.rooms ?? []), defaultFloor);
}

/** The draft version of a live map, when there is one. */
export function builderFromDraft(property: MerchantPropertyDetail, defaultFloor: string): Builder | null {
  const draft = property.draft;
  if (!draft) return null;
  const rooms: RoomStatus[] = (draft.rooms ?? []).map((room) => ({
    roomId: room.zoneId,
    zoneId: room.zoneId,
    name: room.name,
    price: room.price,
    amenities: room.amenities ?? [],
    status: room.isActive === false ? 'offline' : 'available',
    layout: room.layout,
  }));
  return fromPlan(draft, spotsFromRooms(rooms), defaultFloor);
}

/**
 * What an administrator reviews: the proposed map (the draft of a live listing, otherwise the submitted
 * map) and, for a new version, the live map it replaces. Older SVG maps are still shown from their spots.
 */
export function reviewBuilders(property: MerchantPropertyDetail, defaultFloor: string): { proposed: Builder; live: Builder | null } {
  const rooms = property.rooms ?? [];
  const current = fromPlan(property.floorPlans?.[0], [...spotsFromRooms(rooms), ...spotsFromSvgRooms(rooms).spots], defaultFloor);
  const draft = builderFromDraft(property, defaultFloor);
  return draft ? { proposed: draft, live: current } : { proposed: current, live: null };
}

export function toUpsert(builder: Builder, planName: string): FloorPlanUpsertRequest {
  return {
    svgContent: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    planName,
    scene: 'isometric',
    width: builder.width,
    depth: builder.depth,
    floors: builder.floors,
    areas: builder.areas,
    features: builder.features,
    rooms: builder.spots.map((spot) => ({
      zoneId: spot.zoneId,
      name: spot.name.trim() || 'Spot',
      capacity: spot.layout.seats,
      price: spot.price > 0 ? spot.price : 0,
      amenities: spot.amenities,
      isActive: spot.isActive,
      layout: spot.layout,
    })),
  };
}

/** Grows the floor so every area, spot and feature fits, with a margin. */
export function fitFloor(builder: Builder): Builder {
  let halfW = 2;
  let halfD = 2;
  for (const a of builder.areas) {
    halfW = Math.max(halfW, Math.abs(a.x) + a.width / 2);
    halfD = Math.max(halfD, Math.abs(a.z) + a.depth / 2);
  }
  for (const s of builder.spots) {
    const box = spotBox(s.layout);
    halfW = Math.max(halfW, Math.abs(s.layout.x) + box.width / 2);
    halfD = Math.max(halfD, Math.abs(s.layout.z) + box.depth / 2);
  }
  for (const f of builder.features) {
    halfW = Math.max(halfW, Math.abs(f.x) + 0.6);
    halfD = Math.max(halfD, Math.abs(f.z) + 0.6);
  }
  const width = Math.min(60, Math.max(builder.width, Math.ceil(halfW * 2 + 1)));
  const depth = Math.min(60, Math.max(builder.depth, Math.ceil(halfD * 2 + 1)));
  return width === builder.width && depth === builder.depth ? builder : { ...builder, width, depth };
}

// ─── Templates ───────────────────────────────────────────────────────────────

export type BuilderTemplateId = 'smallHotel' | 'pension' | 'restaurant' | 'cafe' | 'blank';
export const TEMPLATE_IDS: BuilderTemplateId[] = ['smallHotel', 'pension', 'restaurant', 'cafe', 'blank'];
export const TEMPLATE_SIZES: Record<BuilderTemplateId, [number, number]> = {
  smallHotel: [18, 12],
  pension: [24, 10],
  restaurant: [16, 12],
  cafe: [12, 9],
  blank: [14, 10],
};

function bed(name: string, area: string, x: number, z: number, price: number, shape: 'single' | 'double' = 'double'): EditableSpot {
  return {
    zoneId: newZoneId('bed'),
    name,
    price,
    amenities: ['Wi-Fi', 'En-suite'],
    isActive: true,
    layout: { kind: 'bed', shape, seats: shape === 'double' ? 2 : 1, x, z, rotation: 0, area },
  };
}

function table(name: string, area: string, x: number, z: number, price: number, shape: 'square' | 'rect' | 'round', seats: number): EditableSpot {
  return {
    zoneId: newZoneId('table'),
    name,
    price,
    amenities: [],
    isActive: true,
    layout: { kind: 'table', shape, seats, x, z, rotation: 0, area },
  };
}

const area = (name: string, type: AreaType, x: number, z: number, width: number, depth: number, label?: string): FloorArea => ({
  id: uid('area'),
  name,
  type,
  x,
  z,
  width,
  depth,
  ...(label ? { label } : {}),
});

const feature = (type: FeatureType, x: number, z: number, rotation = 0): FloorFeature => ({ id: uid('feat'), type, x, z, rotation });

/** Rooms along both sides of a corridor; the corridor runs left to right through the middle. */
function corridor(count: number, roomW: number, roomD: number, price: number, start = 1): Pick<Builder, 'areas' | 'spots' | 'features'> {
  const perSide = Math.ceil(count / 2);
  const areas: FloorArea[] = [];
  const spots: EditableSpot[] = [];
  const features: FloorFeature[] = [];
  const left = -(perSide * roomW) / 2 + roomW / 2;
  for (let i = 0; i < count; i += 1) {
    const top = i < perSide;
    const col = top ? i : i - perSide;
    const x = left + col * roomW;
    const z = top ? 1.25 + roomD / 2 : -1.25 - roomD / 2;
    const name = `Room ${start + i}`;
    const twin = i % 3 === 1;
    areas.push(area(name, 'room', x, z, roomW, roomD, twin ? 'Twin' : 'Standard'));
    if (twin) {
      spots.push(bed(`${name} · Bed A`, name, x - 1.2, z, Math.round(price * 0.55), 'single'));
      spots.push(bed(`${name} · Bed B`, name, x + 1.2, z, Math.round(price * 0.55), 'single'));
    } else {
      spots.push(bed(name, name, x, z, price));
    }
    features.push(feature('door', x + roomW / 2 - 0.8, top ? z - roomD / 2 : z + roomD / 2, 0));
  }
  return { areas, spots, features };
}

export function buildTemplate(id: BuilderTemplateId, width: number, depth: number, price: number, floorName: string): Builder {
  const base: Builder = { width, depth, floors: [floorName || 'Ground floor'], areas: [], features: [], spots: [] };
  if (id === 'smallHotel') {
    const rooms = corridor(6, 5, 4, price);
    return fitFloor({ ...base, ...rooms, features: [...rooms.features, feature('stairs', -width / 2 + 1.2, 0)] });
  }
  if (id === 'pension') {
    const rooms = corridor(8, 4.5, 3.5, price);
    const recX = -(4 * 4.5) / 2 - 2.5;
    return fitFloor({
      ...base,
      areas: [...rooms.areas, area('Reception', 'common', recX, 0, 4.5, 6.5, 'Common Area')],
      spots: rooms.spots,
      features: [...rooms.features, feature('reception', recX, 1.2), feature('door', recX - 2.25, -1.5, 90), feature('plant', recX + 1.2, -2.2)],
    });
  }
  if (id === 'restaurant') {
    const spots: EditableSpot[] = [];
    let n = 1;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const rect = row === 1 && (col === 0 || col === 3);
        spots.push(table(`T-${String(n).padStart(2, '0')}`, 'Main hall', -4.5 + col * 3, 2.6 - row * 2.6, price, rect ? 'rect' : 'square', rect ? 6 : 4));
        n += 1;
      }
    }
    return fitFloor({
      ...base,
      areas: [area('Main hall', 'hall', -1, 0, 13, 8.5), area('Kitchen', 'common', 7.25, 1.5, 3.5, 5.5, 'Staff only')],
      spots,
      features: [feature('kitchen', 7.25, 1.5), feature('restroom', 7.25, -3), feature('door', -1, -4.25, 0), feature('plant', -6.8, 3.6)],
    });
  }
  if (id === 'cafe') {
    const spots: EditableSpot[] = [];
    for (let i = 0; i < 6; i += 1) {
      spots.push(table(`T-${String(i + 1).padStart(2, '0')}`, 'Café floor', -3.5 + (i % 3) * 2.6, i < 3 ? 1.4 : -1.6, price, 'round', 2));
    }
    return fitFloor({
      ...base,
      areas: [area('Café floor', 'hall', -1, 0, 9, 7), area('Bar counter', 'bar', 4.75, 0, 2.5, 7)],
      spots,
      features: [feature('reception', 4.75, 1.5), feature('door', -1, -3.5, 0), feature('window', -5.5, 0, 90), feature('plant', -4.8, 2.8)],
    });
  }
  return base;
}
