'use client';

import type { FloorArea, FloorFeature } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import type { EditableSpot } from '@/components/dine/floorTemplates';
import { spotKind } from '@/components/dine/tableLayout';
import { Icon } from '@/components/guest/ui';
import { FEATURE_ICONS, areaAt, snapTo, spotBox, type Builder } from './builderModel';

export const PX_PER_M = 48;

export type Selection = { kind: 'spot' | 'area' | 'feature'; id: string } | null;

type DragState = {
  mode: 'move' | 'resize';
  kind: 'spot' | 'area' | 'feature';
  id: string;
  startX: number;
  startY: number;
  base: Builder;
  moved: boolean;
};

type FloorCanvasProps = {
  builder: Builder;
  floor: number;
  zoom: number;
  selection: Selection;
  readOnly?: boolean;
  /** Spots flagged by issue checks (drawn red). */
  outside: Set<string>;
  onSelect: (selection: Selection) => void;
  /** Live update while dragging (no undo step). */
  onPreview: (next: Builder) => void;
  /** Drag finished: record one undo step from `base`. */
  onCommit: (next: Builder, base: Builder) => void;
  onDropItem?: (itemId: string, x: number, z: number) => void;
};

const money = (n: number) => n.toLocaleString('en-US');

/** Top-down 2D floor: walled areas, bookable spots and fixed features, all draggable. */
export function FloorCanvas({ builder, floor, zoom, selection, readOnly, outside, onSelect, onPreview, onCommit, onDropItem }: FloorCanvasProps) {
  const t = useTranslations('merchant.builder');
  const s = PX_PER_M * zoom;
  const W = builder.width * s;
  const H = builder.depth * s;
  const drag = useRef<DragState | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const toPx = (x: number, z: number) => ({ left: (x + builder.width / 2) * s, top: (builder.depth / 2 - z) * s });

  const areas = builder.areas.filter((a) => (a.floor ?? 0) === floor);
  const spots = builder.spots.filter((sp) => (sp.layout.floor ?? 0) === floor);
  const features = builder.features.filter((f) => (f.floor ?? 0) === floor);

  function start(event: React.PointerEvent, kind: DragState['kind'], id: string, mode: DragState['mode'] = 'move') {
    event.stopPropagation();
    onSelect({ kind, id });
    if (readOnly || event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { mode, kind, id, startX: event.clientX, startY: event.clientY, base: builder, moved: false };
  }

  function move(event: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dxPx = event.clientX - d.startX;
    const dyPx = event.clientY - d.startY;
    if (!d.moved && Math.hypot(dxPx, dyPx) < 3) return;
    d.moved = true;
    const dx = dxPx / s;
    const dz = -dyPx / s;
    onPreview(apply(d, dx, dz));
  }

  function apply(d: DragState, dx: number, dz: number): Builder {
    const b = d.base;
    const half = (v: number, size: number, limit: number) => Math.min(limit / 2 - size / 2, Math.max(-limit / 2 + size / 2, v));
    if (d.kind === 'spot') {
      return {
        ...b,
        spots: b.spots.map((sp) => {
          if (sp.zoneId !== d.id) return sp;
          const box = spotBox(sp.layout);
          return {
            ...sp,
            layout: {
              ...sp.layout,
              x: snapTo(half(sp.layout.x + dx, box.width, b.width), 0.1),
              z: snapTo(half(sp.layout.z + dz, box.depth, b.depth), 0.1),
            },
          };
        }),
      };
    }
    if (d.kind === 'feature') {
      return {
        ...b,
        features: b.features.map((f) =>
          f.id === d.id ? { ...f, x: snapTo(half(f.x + dx, 0.8, b.width), 0.1), z: snapTo(half(f.z + dz, 0.8, b.depth), 0.1) } : f,
        ),
      };
    }
    const area = b.areas.find((a) => a.id === d.id);
    if (!area) return b;
    if (d.mode === 'resize') {
      const width = Math.max(2, snapTo(area.width + dx, 0.25));
      const depth = Math.max(2, snapTo(area.depth - dz, 0.25));
      const left = area.x - area.width / 2;
      const top = area.z + area.depth / 2;
      return {
        ...b,
        areas: b.areas.map((a) => (a.id === area.id ? { ...a, width, depth, x: left + width / 2, z: top - depth / 2 } : a)),
      };
    }
    // Moving an area carries everything inside it.
    const mx = snapTo(half(area.x + dx, area.width, b.width), 0.25) - area.x;
    const mz = snapTo(half(area.z + dz, area.depth, b.depth), 0.25) - area.z;
    const inside = (x: number, z: number) => Math.abs(x - area.x) <= area.width / 2 && Math.abs(z - area.z) <= area.depth / 2;
    const af = area.floor ?? 0;
    return {
      ...b,
      areas: b.areas.map((a) => (a.id === area.id ? { ...a, x: a.x + mx, z: a.z + mz } : a)),
      spots: b.spots.map((sp) =>
        (sp.layout.floor ?? 0) === af && inside(sp.layout.x, sp.layout.z)
          ? { ...sp, layout: { ...sp.layout, x: snapTo(sp.layout.x + mx, 0.1), z: snapTo(sp.layout.z + mz, 0.1) } }
          : sp,
      ),
      features: b.features.map((f) =>
        (f.floor ?? 0) === af && (inside(f.x, f.z) || onWall(area, f)) ? { ...f, x: snapTo(f.x + mx, 0.1), z: snapTo(f.z + mz, 0.1) } : f,
      ),
    };
  }

  function end(event: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    const dx = (event.clientX - d.startX) / s;
    const dz = -(event.clientY - d.startY) / s;
    let next = apply(d, dx, dz);
    if (d.kind === 'spot') {
      // A spot dropped into a walled area belongs to it; dropped outside, it belongs to none.
      next = {
        ...next,
        spots: next.spots.map((sp) => {
          if (sp.zoneId !== d.id) return sp;
          const home = areaAt(next, sp.layout.floor ?? 0, sp.layout.x, sp.layout.z);
          const layout = { ...sp.layout };
          if (home) layout.area = home.name;
          else delete layout.area;
          return { ...sp, layout };
        }),
      };
    }
    onCommit(next, d.base);
  }

  function drop(event: React.DragEvent) {
    const item = event.dataTransfer.getData('text/x-floor-item');
    if (!item || !onDropItem || !ref.current) return;
    event.preventDefault();
    const rect = ref.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / s - builder.width / 2;
    const z = builder.depth / 2 - (event.clientY - rect.top) / s;
    onDropItem(item, snapTo(x, 0.1), snapTo(z, 0.1));
  }

  return (
    <div
      ref={ref}
      className="fb-canvas"
      style={{ width: W, height: H }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerDown={() => onSelect(null)}
      onDragOver={(e) => onDropItem && !readOnly && e.preventDefault()}
      onDrop={drop}
    >
      <div className="fb-floor" />
      {areas.map((a) => {
        const p = toPx(a.x - a.width / 2, a.z + a.depth / 2);
        const sel = selection?.kind === 'area' && selection.id === a.id;
        return (
          <div
            key={a.id}
            className={`fb-area fb-area--${a.type ?? 'room'}${sel ? ' is-sel' : ''}`}
            style={{ left: p.left, top: p.top, width: a.width * s, height: a.depth * s }}
            onPointerDown={(e) => start(e, 'area', a.id)}
          >
            <div className="fb-area__head" style={{ fontSize: Math.max(10, 14 * Math.min(1, zoom)) }}>
              <strong>{a.name}</strong>
              {a.label && zoom >= 0.7 && <span className="fb-area__tag">{a.label}</span>}
            </div>
            {sel && !readOnly && <span className="fb-resize" onPointerDown={(e) => start(e, 'area', a.id, 'resize')} />}
          </div>
        );
      })}
      {features.map((f) => (
        <FeatureMark
          key={f.id}
          feature={f}
          pos={toPx(f.x, f.z)}
          zoom={zoom}
          selected={selection?.kind === 'feature' && selection.id === f.id}
          label={t(`features.${f.type}`)}
          onPointerDown={(e) => start(e, 'feature', f.id)}
        />
      ))}
      {spots.map((sp) => (
        <SpotCard
          key={sp.zoneId}
          spot={sp}
          pos={toPx(sp.layout.x, sp.layout.z)}
          scale={s}
          selected={selection?.kind === 'spot' && selection.id === sp.zoneId}
          outside={outside.has(sp.zoneId)}
          onPointerDown={(e) => start(e, 'spot', sp.zoneId)}
        />
      ))}
    </div>
  );
}

function onWall(area: FloorArea, f: FloorFeature) {
  if (f.type !== 'door' && f.type !== 'window') return false;
  return Math.abs(f.x - area.x) <= area.width / 2 + 0.3 && Math.abs(f.z - area.z) <= area.depth / 2 + 0.3;
}

function FeatureMark({
  feature,
  pos,
  zoom,
  selected,
  label,
  onPointerDown,
}: {
  feature: FloorFeature;
  pos: { left: number; top: number };
  zoom: number;
  selected: boolean;
  label: string;
  onPointerDown: (e: React.PointerEvent) => void;
}) {
  const rotate = `translate(-50%, -50%) rotate(${feature.rotation ?? 0}deg) scale(${Math.max(0.6, zoom)})`;
  const cls = `fb-feat${selected ? ' is-sel' : ''}`;
  if (feature.type === 'door' || feature.type === 'window') {
    return (
      <span
        className={`${cls} fb-feat--${feature.type}`}
        style={{ left: pos.left, top: pos.top, transform: rotate }}
        onPointerDown={onPointerDown}
        title={label}
        aria-label={label}
      />
    );
  }
  return (
    <span
      className={`${cls} fb-feat--chip fb-feat--${feature.type}`}
      style={{ left: pos.left, top: pos.top, transform: rotate }}
      onPointerDown={onPointerDown}
      title={label}
    >
      <Icon name={FEATURE_ICONS[feature.type]} />
      {feature.type === 'reception' && label}
    </span>
  );
}

function SpotCard({
  spot,
  pos,
  scale,
  selected,
  outside,
  onPointerDown,
}: {
  spot: EditableSpot;
  pos: { left: number; top: number };
  scale: number;
  selected: boolean;
  outside: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
}) {
  const t = useTranslations('merchant.builder');
  const box = spotBox(spot.layout);
  const kind = spotKind(spot.layout);
  const w = box.width * scale;
  const h = box.depth * scale;
  const rotated = Math.abs(Math.round((spot.layout.rotation ?? 0) / 90)) % 2 === 1;
  const blocked = !!spot.layout.blockedFrom;
  const area = spot.layout.area;
  const short = area && spot.name.startsWith(`${area} · `) ? spot.name.slice(area.length + 3) : spot.name;
  const compact = h < 52;
  const tiny = h < 44 || w < 60;
  return (
    <>
      {outside && (
        <span className="fb-warn" style={{ left: pos.left, top: pos.top - h / 2 }}>
          <Icon name="error" />
          {t('canvas.outside')}
        </span>
      )}
      <div
        className={`fb-spot${tiny ? ' is-tiny' : ''}${selected ? ' is-sel' : ''}${outside ? ' is-out' : ''}${!spot.isActive ? ' is-off' : ''}${blocked ? ' is-blocked' : ''}`}
        style={{
          left: pos.left - (rotated ? h : w) / 2,
          top: pos.top - (rotated ? w : h) / 2,
          width: rotated ? h : w,
          height: rotated ? w : h,
        }}
        onPointerDown={onPointerDown}
        role="button"
        aria-pressed={selected}
        aria-label={spot.name}
      >
        <div className="fb-spot__top">
          <Icon name={kind === 'bed' ? (spot.layout.shape === 'single' ? 'single_bed' : 'bed') : 'table_restaurant'} />
          {selected ? (
            <span className="fb-spot__badge">
              <Icon name="check" />
              {t('canvas.selected')}
            </span>
          ) : outside ? (
            <span className="fb-spot__badge">{t('canvas.unassigned')}</span>
          ) : null}
        </div>
        {!tiny && <div>
          <strong>{short}</strong>
          {!compact && (
            <small className={spot.price > 0 ? '' : 'is-bad'}>
              {spot.price > 0 ? `${money(spot.price)} ETB` : t('canvas.noPrice')}
              {spot.price > 0 && selected ? ` · ${t('guests', { count: spot.layout.seats })}` : ''}
            </small>
          )}
        </div>}
      </div>
    </>
  );
}
