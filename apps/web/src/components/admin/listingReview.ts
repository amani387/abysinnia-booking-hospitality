import type { FloorArea } from '@ethiopia-booking/api-types';
import type { EditableSpot } from '@/components/dine/floorTemplates';
import { bedSize, spotFootprint, spotKind } from '@/components/dine/tableLayout';
import { areaAt, findIssues, type Builder } from '@/components/floor/builderModel';

export type CardStatus = 'unchanged' | 'new' | 'price' | 'updated' | 'removed' | 'active' | 'inactive';

export type AreaCard = {
  key: string;
  name: string;
  area?: FloorArea;
  common: boolean;
  spots: EditableSpot[];
  status: CardStatus;
  rate?: number;
  liveRate?: number;
  features: string[];
};

const floorOf = (s: EditableSpot) => s.layout.floor ?? 0;

/** The area a spot belongs to: the walled area it stands in, else the area name it carries. */
function areaKeyOf(builder: Builder, spot: EditableSpot): string {
  const inArea = areaAt(builder, floorOf(spot), spot.layout.x, spot.layout.z);
  return inArea?.name ?? spot.layout.area?.trim() ?? '';
}

const minPrice = (spots: EditableSpot[]) => {
  const prices = spots.filter((s) => s.isActive && s.price > 0).map((s) => s.price);
  return prices.length ? Math.min(...prices) : undefined;
};

function compare(spots: EditableSpot[], live: Builder | null): CardStatus {
  if (!live) return spots.length && spots.every((s) => !s.isActive) ? 'inactive' : 'active';
  const before = new Map(live.spots.map((s) => [s.zoneId, s]));
  const matched = spots.filter((s) => before.has(s.zoneId));
  if (!matched.length) return 'new';
  if (matched.some((s) => before.get(s.zoneId)!.price !== s.price)) return 'price';
  const changed =
    matched.length !== spots.length ||
    matched.some((s) => {
      const b = before.get(s.zoneId)!;
      return (
        b.name !== s.name ||
        b.isActive !== s.isActive ||
        b.layout.seats !== s.layout.seats ||
        b.layout.shape !== s.layout.shape ||
        (b.amenities ?? []).join('|') !== (s.amenities ?? []).join('|') ||
        Math.abs(b.layout.x - s.layout.x) > 0.05 ||
        Math.abs(b.layout.z - s.layout.z) > 0.05
      );
    });
  return changed ? 'updated' : 'unchanged';
}

/** One card per area (or loose spot) on a floor, with how it differs from the live map. */
export function areaCards(proposed: Builder, live: Builder | null, floor: number, includeRemoved: boolean): AreaCard[] {
  const spots = proposed.spots.filter((s) => floorOf(s) === floor);
  const groups = new Map<string, EditableSpot[]>();
  for (const s of spots) {
    const key = areaKeyOf(proposed, s) || `spot:${s.zoneId}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const cards: AreaCard[] = [];
  const areas = proposed.areas.filter((a) => (a.floor ?? 0) === floor);
  const liveSpots = new Map((live?.spots ?? []).map((s) => [s.zoneId, s]));
  for (const area of areas) {
    const members = groups.get(area.name) ?? [];
    groups.delete(area.name);
    const common = area.type === 'common' || (!members.length && area.type !== 'room');
    const features = proposed.features
      .filter((f) => (f.floor ?? 0) === floor && Math.abs(f.x - area.x) <= area.width / 2 && Math.abs(f.z - area.z) <= area.depth / 2)
      .map((f) => f.type)
      .filter((type) => type !== 'door' && type !== 'window');
    cards.push({
      key: area.id,
      name: area.name,
      area,
      common,
      spots: members,
      status: common ? 'active' : compare(members, live),
      rate: minPrice(members),
      liveRate: minPrice(members.map((m) => liveSpots.get(m.zoneId)).filter(Boolean) as EditableSpot[]),
      features,
    });
  }
  for (const [key, members] of groups) {
    cards.push({
      key,
      name: key.startsWith('spot:') ? members[0]!.name : key,
      common: false,
      spots: members,
      status: compare(members, live),
      rate: minPrice(members),
      liveRate: minPrice(members.map((m) => liveSpots.get(m.zoneId)).filter(Boolean) as EditableSpot[]),
      features: [],
    });
  }
  if (includeRemoved && live) {
    const kept = new Set(proposed.spots.map((s) => s.zoneId));
    const gone = live.spots.filter((s) => floorOf(s) === floor && !kept.has(s.zoneId));
    const byArea = new Map<string, EditableSpot[]>();
    for (const s of gone) {
      const key = areaKeyOf(live, s) || s.name;
      byArea.set(key, [...(byArea.get(key) ?? []), s]);
    }
    for (const [name, members] of byArea) {
      cards.push({ key: `removed:${name}`, name, common: false, spots: members, status: 'removed', rate: minPrice(members), features: [] });
    }
  }
  return cards;
}

export type SpotSummary = { kind: 'single' | 'double' | 'twin' | 'beds' | 'table' | 'tables'; count: number; seats: number };

export function summarize(spots: EditableSpot[]): SpotSummary {
  const seats = spots.reduce((s, spot) => s + (spot.layout.seats ?? 1), 0);
  const beds = spots.filter((s) => spotKind(s.layout) === 'bed');
  if (beds.length === spots.length && spots.length) {
    if (spots.length === 1) return { kind: spots[0]!.layout.shape === 'single' ? 'single' : 'double', count: 1, seats };
    if (spots.length === 2 && beds.every((b) => b.layout.shape === 'single')) return { kind: 'twin', count: 2, seats };
    return { kind: 'beds', count: spots.length, seats };
  }
  return { kind: spots.length === 1 ? 'table' : 'tables', count: spots.length, seats };
}

const footprint = (s: EditableSpot) => (spotKind(s.layout) === 'bed' ? bedSize(s.layout.shape) : spotFootprint(s.layout));

function overlaps(builder: Builder): number {
  let count = 0;
  const spots = builder.spots;
  for (let i = 0; i < spots.length; i += 1) {
    for (let j = i + 1; j < spots.length; j += 1) {
      const a = spots[i]!;
      const b = spots[j]!;
      if (floorOf(a) !== floorOf(b)) continue;
      // Real footprints (not the readable card size) so two beds side by side do not count.
      const fa = footprint(a);
      const fb = footprint(b);
      const ox = (fa.width + fb.width) / 2 - Math.abs(a.layout.x - b.layout.x);
      const oz = (fa.depth + fb.depth) / 2 - Math.abs(a.layout.z - b.layout.z);
      if (ox > 0.1 && oz > 0.1) count += 1;
    }
  }
  return count;
}

export type Check = { key: 'inside' | 'priced' | 'overlap' | 'photos' | 'names'; ok: boolean; count: number };

export function automatedChecks(builder: Builder, photos: number): Check[] {
  const issues = findIssues(builder);
  const outside = issues.filter((i) => i.kind === 'outside').length;
  const unpriced = builder.spots.filter((s) => s.isActive && !(s.price > 0)).length;
  const unnamed = issues.filter((i) => i.kind === 'name').length;
  const overlap = overlaps(builder);
  return [
    { key: 'inside', ok: outside === 0, count: outside },
    { key: 'priced', ok: unpriced === 0, count: unpriced },
    { key: 'overlap', ok: overlap === 0, count: overlap },
    { key: 'names', ok: unnamed === 0, count: unnamed },
    { key: 'photos', ok: photos >= 3, count: photos },
  ];
}

export type PriceRow = { spot: EditableSpot; area: string; before?: number; change: 'same' | 'up' | 'down' | 'new' | 'removed' };

export function priceRows(proposed: Builder, live: Builder | null): PriceRow[] {
  const before = new Map((live?.spots ?? []).map((s) => [s.zoneId, s]));
  const rows: PriceRow[] = proposed.spots.map((spot) => {
    const old = before.get(spot.zoneId);
    const change: PriceRow['change'] = !live ? 'same' : !old ? 'new' : old.price === spot.price ? 'same' : spot.price > old.price ? 'up' : 'down';
    return { spot, area: areaKeyOf(proposed, spot), before: old?.price, change };
  });
  if (live) {
    const kept = new Set(proposed.spots.map((s) => s.zoneId));
    for (const spot of live.spots) if (!kept.has(spot.zoneId)) rows.push({ spot, area: areaKeyOf(live, spot), before: spot.price, change: 'removed' });
  }
  return rows;
}

const GROUPS: Array<{ key: 'connectivity' | 'comfort' | 'hospitality'; match: RegExp }> = [
  { key: 'connectivity', match: /wi-?fi|power|tv|desk|generator|internet|outlet/i },
  { key: 'comfort', match: /suite|bath|water|view|balcony|air|linen|bed|quiet|window|heating/i },
];

/** Every amenity on any spot, grouped the way the design lists them. */
export function amenityGroups(builder: Builder): Record<'connectivity' | 'comfort' | 'hospitality', string[]> {
  const all = [...new Set(builder.spots.flatMap((s) => s.amenities ?? []))].sort();
  const out = { connectivity: [] as string[], comfort: [] as string[], hospitality: [] as string[] };
  for (const a of all) out[GROUPS.find((g) => g.match.test(a))?.key ?? 'hospitality'].push(a);
  return out;
}
