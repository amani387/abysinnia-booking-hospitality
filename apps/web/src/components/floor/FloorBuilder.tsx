'use client';

import type { FloorArea, FloorFeature, MerchantPropertyDetail, RoomStatus } from '@ethiopia-booking/api-types';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bedLayout, nextTableName, newZoneId, spotsFromSvgRooms, tableLayout, type EditableSpot } from '@/components/dine/floorTemplates';
import { spotKind } from '@/components/dine/tableLayout';
import { Icon } from '@/components/guest/ui';
import { useDialog } from '@/components/system/Dialog';
import { api, getToken } from '@/lib/api-client';
import { formatEthiopianRange } from '@/lib/ethiopianDate';
import {
  AMENITIES,
  LIBRARY,
  TEMPLATE_IDS,
  TEMPLATE_SIZES,
  areaAt,
  buildTemplate,
  builderFromDraft,
  builderFromLive,
  findIssues,
  fitFloor,
  spotBox,
  toUpsert,
  uid,
  type Builder,
  type BuilderTemplateId,
  type LibraryItem,
} from './builderModel';
import { FloorCanvas, PX_PER_M, type Selection } from './FloorCanvas';
import '@/components/guest/guest.css';
import '@/components/merchant/onboarding.css';
import '@/components/dine/dine-floor.css';
import './builder.css';

const IsometricFloor = dynamic(() => import('@/components/dine/IsometricFloor').then((m) => m.IsometricFloor), {
  ssr: false,
  loading: () => <div className="g-skel" style={{ height: '100%', borderRadius: 0 }} />,
});

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';
type Mode = 'loading' | 'picker' | 'edit' | 'readonly';

const AUTOSAVE_MS = 1200;
const HISTORY_MAX = 60;

function useNarrow(query = '(max-width: 860px)') {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return narrow;
}

export function FloorBuilder({ propertyId, initialProperty }: { propertyId: string; /** Skip loading (previews and tests). */ initialProperty?: MerchantPropertyDetail }) {
  const t = useTranslations('merchant.builder');
  const dialog = useDialog();
  const { locale } = useParams<{ locale: string }>();
  const narrow = useNarrow();

  const [property, setProperty] = useState<MerchantPropertyDetail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [mode, setMode] = useState<Mode>('loading');
  const [builder, setBuilder] = useState<Builder | null>(null);
  const [past, setPast] = useState<Builder[]>([]);
  const [future, setFuture] = useState<Builder[]>([]);
  const [floor, setFloor] = useState(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState<'2d' | '3d'>('2d');
  const [preview, setPreview] = useState(false);
  const [save, setSave] = useState<SaveState>('saved');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState('');
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const lastKey = useRef<{ key: string; at: number } | null>(null);
  const saving = useRef(false);
  const queued = useRef(false);
  const latest = useRef<Builder | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  latest.current = builder;
  const isDine = property?.category === 'dine';
  const live = !!property?.isApproved;
  const pendingReview = !!property?.submittedForReview;
  const readOnly = mode === 'readonly' || preview;

  const showToast = useCallback((text: string, bad?: boolean) => {
    setToast({ text, bad });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  // ─── Loading ──────────────────────────────────────────────────────────────
  const open = useCallback(
    (p: MerchantPropertyDetail) => {
      setProperty(p);
      const ground = t('floors.ground');
      const draft = builderFromDraft(p, ground);
      const published = builderFromLive(p, ground);
      if (p.isApproved) {
        // Live listings are edited through a draft version; without one, the live map is read-only.
        if (draft) {
          setBuilder(draft);
          setMode(p.submittedForReview ? 'readonly' : 'edit');
        } else {
          setBuilder(published);
          setMode('readonly');
        }
        return;
      }
      if (published) {
        setBuilder(published);
        setMode('edit');
        return;
      }
      const legacy = (p.rooms ?? []).filter((r) => r.zoneId && !r.layout);
      if (legacy.length) {
        const converted = spotsFromSvgRooms(legacy);
        setBuilder(fitFloor({ width: converted.width, depth: converted.depth, floors: [ground], areas: [], features: [], spots: converted.spots }));
        setSave('dirty');
        setMode('edit');
        return;
      }
      setMode('picker');
    },
    [t],
  );

  useEffect(() => {
    if (initialProperty) {
      open(initialProperty);
      return;
    }
    const token = getToken();
    if (!token) return;
    api
      .getMerchantProperty(propertyId, token)
      .then(open)
      .catch((err) => setLoadError(err instanceof Error ? err.message : t('loadError')));
  }, [propertyId, open, t, initialProperty]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // ─── Editing with undo ───────────────────────────────────────────────────
  const commit = useCallback(
    (next: Builder, base?: Builder, key?: string) => {
      const current = base ?? latest.current;
      if (!current) return;
      const coalesce = key && lastKey.current?.key === key && Date.now() - lastKey.current.at < 900;
      if (!coalesce) {
        setPast((p) => [...p.slice(-HISTORY_MAX + 1), current]);
        setFuture([]);
      }
      lastKey.current = key ? { key, at: Date.now() } : null;
      setBuilder(next);
      setSave('dirty');
    },
    [],
  );

  const change = useCallback(
    (update: (b: Builder) => Builder, key?: string) => {
      const current = latest.current;
      if (!current || readOnly) return;
      commit(update(current), current, key);
    },
    [commit, readOnly],
  );

  function undo() {
    if (!past.length || !builder) return;
    setFuture((f) => [builder, ...f]);
    setBuilder(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    setSave('dirty');
    lastKey.current = null;
  }

  function redo() {
    if (!future.length || !builder) return;
    setPast((p) => [...p, builder]);
    setBuilder(future[0]);
    setFuture((f) => f.slice(1));
    setSave('dirty');
    lastKey.current = null;
  }

  // ─── Autosave ─────────────────────────────────────────────────────────────
  const persist = useCallback(async () => {
    const current = latest.current;
    const token = getToken();
    if (!current || !token) return;
    if (saving.current) {
      queued.current = true;
      return;
    }
    saving.current = true;
    setSave('saving');
    try {
      const saved = await api.upsertFloorPlan(propertyId, toUpsert(current, isDine ? 'Dining Room' : 'Main Floor'), token);
      setProperty(saved);
      setSaveError('');
      setSavedAt(Date.now());
      setSave(latest.current === current ? 'saved' : 'dirty');
    } catch (err) {
      setSave('error');
      const message = err instanceof Error ? err.message : t('saveFailed');
      setSaveError(message);
      showToast(message, true);
    } finally {
      saving.current = false;
      if (queued.current) {
        queued.current = false;
        void persist();
      }
    }
  }, [propertyId, isDine, t, showToast]);

  useEffect(() => {
    if (save !== 'dirty' || mode !== 'edit') return;
    const timer = window.setTimeout(() => void persist(), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [builder, save, mode, persist]);

  useEffect(() => {
    if (save === 'saved') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [save]);

  // ─── Derived ──────────────────────────────────────────────────────────────
  const issues = useMemo(() => (builder ? findIssues(builder) : []), [builder]);
  const outside = useMemo(() => new Set(issues.filter((i) => i.kind === 'outside').map((i) => i.zoneId)), [issues]);
  const selectedSpot = selection?.kind === 'spot' ? builder?.spots.find((s) => s.zoneId === selection.id) : undefined;
  const selectedArea = selection?.kind === 'area' ? builder?.areas.find((a) => a.id === selection.id) : undefined;
  const selectedFeature = selection?.kind === 'feature' ? builder?.features.find((f) => f.id === selection.id) : undefined;
  const floorAreas = builder?.areas.filter((a) => (a.floor ?? 0) === floor) ?? [];
  const floorSpots = builder?.spots.filter((s) => (s.layout.floor ?? 0) === floor) ?? [];

  // ─── Adding from the library ─────────────────────────────────────────────
  function place(item: LibraryItem, at?: { x: number; z: number }) {
    if (!builder || readOnly) return;
    const target = at ?? defaultSpot(item);
    if (item.group === 'areas') {
      const count = builder.areas.filter((a) => a.type === item.area).length + 1;
      const name = item.area === 'room' ? nextRoomName(builder) : `${t(`library.${item.id}`)}${count > 1 ? ` ${count}` : ''}`;
      const next: FloorArea = {
        id: uid('area'),
        name,
        type: item.area,
        floor,
        x: target.x,
        z: target.z,
        width: item.size[0],
        depth: item.size[1],
        ...(item.area === 'room' ? { label: t('labels.standard') } : {}),
      };
      change((b) => fitFloor({ ...b, areas: [...b.areas, next] }));
      setSelection({ kind: 'area', id: next.id });
      return;
    }
    if (item.group === 'features') {
      const next: FloorFeature = { id: uid('feat'), type: item.feature, floor, x: target.x, z: target.z, rotation: 0 };
      change((b) => fitFloor({ ...b, features: [...b.features, next] }));
      setSelection({ kind: 'feature', id: next.id });
      return;
    }
    const home = areaAt(builder, floor, target.x, target.z);
    const kind = item.layout.kind ?? 'table';
    const layoutBase =
      kind === 'bed'
        ? bedLayout(item.layout.shape as 'single' | 'double', target.x, target.z, home?.name ?? '')
        : tableLayout(item.layout.shape as 'square' | 'rect' | 'round', item.layout.seats, target.x, target.z, home?.name);
    const layout = { ...layoutBase, seats: item.layout.seats, floor };
    if (!home) delete layout.area;
    const sameKind = builder.spots.filter((s) => spotKind(s.layout) === kind);
    const spot: EditableSpot = {
      zoneId: newZoneId(kind),
      name: spotName(builder, kind, item, home?.name),
      price: sameKind[sameKind.length - 1]?.price ?? property?.priceFrom ?? 0,
      amenities: [],
      isActive: true,
      layout,
    };
    change((b) => fitFloor({ ...b, spots: [...b.spots, spot] }));
    setSelection({ kind: 'spot', id: spot.zoneId });
  }

  /** New items go into the selected room, or the middle of the floor, nudged off anything already there. */
  function defaultSpot(item: LibraryItem): { x: number; z: number } {
    if (!builder) return { x: 0, z: 0 };
    const room = selectedArea ?? (selectedSpot ? areaAt(builder, floor, selectedSpot.layout.x, selectedSpot.layout.z) : undefined);
    const origin = item.group !== 'areas' && room ? { x: room.x, z: room.z } : { x: 0, z: 0 };
    const taken = (x: number, z: number) =>
      item.group === 'areas'
        ? floorAreas.some((a) => Math.abs(a.x - x) < (a.width + item.size[0]) / 2 && Math.abs(a.z - z) < (a.depth + item.size[1]) / 2)
        : floorSpots.some((s) => Math.abs(s.layout.x - x) < spotBox(s.layout).width && Math.abs(s.layout.z - z) < spotBox(s.layout).depth);
    const step = item.group === 'areas' ? 1 : 0.6;
    for (let ring = 0; ring < 30; ring += 1) {
      for (const [dx, dz] of [[0, 0], [1, 0], [0, -1], [-1, 0], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) {
        const x = origin.x + dx * ring * step * (item.group === 'areas' ? 5 : 2.6);
        const z = origin.z + dz * ring * step * (item.group === 'areas' ? 4 : 2);
        if (!taken(x, z)) return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
      }
    }
    return origin;
  }

  function nextRoomName(b: Builder) {
    let n = b.areas.filter((a) => a.type === 'room').length + 1;
    while (b.areas.some((a) => a.name === `Room ${n}`)) n += 1;
    return `Room ${n}`;
  }

  function spotName(b: Builder, kind: 'bed' | 'table', item: LibraryItem & { group: 'spots' }, area?: string) {
    if (item.label) {
      let n = b.spots.filter((s) => s.name.startsWith(item.label!)).length + 1;
      while (b.spots.some((s) => s.name === `${item.label} ${n}`)) n += 1;
      return `${item.label} ${n}`;
    }
    if (kind === 'table') return nextTableName(b.spots);
    if (!area) return `Bed ${b.spots.filter((s) => spotKind(s.layout) === 'bed').length + 1}`;
    const inRoom = b.spots.filter((s) => s.layout.area === area);
    return inRoom.length === 0 ? area : `${area} · Bed ${String.fromCharCode(65 + inRoom.length)}`;
  }

  // ─── Selection edits ─────────────────────────────────────────────────────
  function updateSpot(zoneId: string, patch: (s: EditableSpot) => EditableSpot, key?: string) {
    change((b) => ({ ...b, spots: b.spots.map((s) => (s.zoneId === zoneId ? patch(s) : s)) }), key);
  }

  function updateArea(id: string, patch: Partial<FloorArea>, key?: string) {
    change((b) => {
      const before = b.areas.find((a) => a.id === id);
      const areas = b.areas.map((a) => (a.id === id ? { ...a, ...patch } : a));
      // Renaming an area renames the spots that belong to it.
      const renamed = before && patch.name !== undefined && patch.name !== before.name;
      return {
        ...b,
        areas,
        spots: renamed
          ? b.spots.map((s) =>
              s.layout.area === before!.name && (s.layout.floor ?? 0) === (before!.floor ?? 0)
                ? {
                    ...s,
                    name: s.name === before!.name ? patch.name! : s.name.replace(`${before!.name} · `, `${patch.name} · `),
                    layout: { ...s.layout, area: patch.name },
                  }
                : s,
            )
          : b.spots,
      };
    }, key);
  }

  function removeSelection() {
    if (!selection || readOnly) return;
    change((b) => ({
      ...b,
      spots: selection.kind === 'spot' ? b.spots.filter((s) => s.zoneId !== selection.id) : b.spots,
      areas: selection.kind === 'area' ? b.areas.filter((a) => a.id !== selection.id) : b.areas,
      features: selection.kind === 'feature' ? b.features.filter((f) => f.id !== selection.id) : b.features,
    }));
    setSelection(null);
  }

  function duplicateSelection() {
    if (!builder || !selection || readOnly) return;
    if (selectedSpot) {
      const kind = spotKind(selectedSpot.layout);
      const x = selectedSpot.layout.x + spotBox(selectedSpot.layout).width + 0.2;
      const home = areaAt(builder, floor, x, selectedSpot.layout.z);
      const layout = { ...selectedSpot.layout, x };
      if (home) layout.area = home.name;
      else delete layout.area;
      const copy: EditableSpot = {
        ...selectedSpot,
        zoneId: newZoneId(kind),
        name: kind === 'table' ? nextTableName(builder.spots) : `${selectedSpot.name} (2)`,
        layout,
      };
      change((b) => fitFloor({ ...b, spots: [...b.spots, copy] }));
      setSelection({ kind: 'spot', id: copy.zoneId });
    } else if (selectedArea) {
      const name = selectedArea.type === 'room' ? nextRoomName(builder) : `${selectedArea.name} (2)`;
      const dx = selectedArea.width + 0.5;
      const copy: FloorArea = { ...selectedArea, id: uid('area'), name, x: selectedArea.x + dx };
      const inside = builder.spots.filter((s) => s.layout.area === selectedArea.name && (s.layout.floor ?? 0) === (selectedArea.floor ?? 0));
      const spots = inside.map((s) => ({
        ...s,
        zoneId: newZoneId(spotKind(s.layout)),
        name: s.name.replace(selectedArea.name, name),
        layout: { ...s.layout, x: s.layout.x + dx, area: name },
      }));
      change((b) => fitFloor({ ...b, areas: [...b.areas, copy], spots: [...b.spots, ...spots] }));
      setSelection({ kind: 'area', id: copy.id });
    } else if (selectedFeature) {
      const copy = { ...selectedFeature, id: uid('feat'), x: selectedFeature.x + 1 };
      change((b) => fitFloor({ ...b, features: [...b.features, copy] }));
      setSelection({ kind: 'feature', id: copy.id });
    }
  }

  // Keyboard: delete, undo/redo, nudge, escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable]')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        removeSelection();
      } else if (e.key === 'Escape') {
        setSelection(null);
        setIssuesOpen(false);
      } else if (selection && e.key.startsWith('Arrow') && !readOnly) {
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 0.1;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dz = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
        const r = (v: number) => Math.round(v * 10) / 10;
        change(
          (b) => ({
            ...b,
            spots: b.spots.map((s) => (selection.kind === 'spot' && s.zoneId === selection.id ? { ...s, layout: { ...s.layout, x: r(s.layout.x + dx), z: r(s.layout.z + dz) } } : s)),
            areas: b.areas.map((a) => (selection.kind === 'area' && a.id === selection.id ? { ...a, x: r(a.x + dx), z: r(a.z + dz) } : a)),
            features: b.features.map((f) => (selection.kind === 'feature' && f.id === selection.id ? { ...f, x: r(f.x + dx), z: r(f.z + dz) } : f)),
          }),
          `nudge-${selection.id}`,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ─── Floors, zoom, templates ─────────────────────────────────────────────
  function addFloor() {
    if (!builder || readOnly) return;
    const n = builder.floors.length;
    change((b) => ({ ...b, floors: [...b.floors, t('floors.nth', { n })] }));
    setFloor(n);
    setSelection(null);
  }

  async function renameFloor(index: number) {
    if (!builder || readOnly) return;
    const name = await dialog.prompt({
      title: t('floors.renameTitle'),
      label: t('floors.rename'),
      defaultValue: builder.floors[index],
      maxLength: 40,
      confirmLabel: t('floors.renameSave'),
    });
    if (!name?.trim()) return;
    change((b) => ({ ...b, floors: b.floors.map((f, i) => (i === index ? name.trim().slice(0, 40) : f)) }));
  }

  const fit = useCallback(() => {
    const box = scrollRef.current;
    const b = latest.current;
    if (!box || !b) return;
    const z = Math.min((box.clientWidth - 80) / (b.width * PX_PER_M), (box.clientHeight - 120) / (b.depth * PX_PER_M));
    setZoom(Math.max(0.4, Math.min(2, Math.round(z * 10) / 10)));
  }, []);

  useEffect(() => {
    if (mode === 'edit' || mode === 'readonly') fit();
  }, [mode, fit, narrow]);

  function applyTemplate(id: BuilderTemplateId, width: number, depth: number, floorName: string) {
    const price = property?.priceFrom ?? (isDine ? 1000 : 2500);
    const next = buildTemplate(id, width, depth, price, floorName);
    if (builder) commit(next, builder);
    else {
      setBuilder(next);
      setSave('dirty');
    }
    setFloor(0);
    setSelection(null);
    setMode('edit');
    window.setTimeout(fit, 30);
  }

  // ─── Versions and review ─────────────────────────────────────────────────
  function startNewVersion() {
    if (!builder) return;
    setMode('edit');
    setSave('dirty');
    setPast([]);
    setFuture([]);
    showToast(t('version.started', { version: (property?.floorPlans?.[0]?.version ?? 1) + 1 }));
  }

  async function discardDraft() {
    const token = getToken();
    if (!token) return;
    const ok = await dialog.confirm({
      tone: 'danger',
      icon: 'delete',
      title: t('version.discard'),
      body: t('version.discardConfirm'),
      confirmLabel: t('version.discardYes'),
    });
    if (!ok) return;
    try {
      const p = await api.discardFloorPlanDraft(propertyId, token);
      open(p);
      setPast([]);
      setFuture([]);
      setSave('saved');
      showToast(t('version.discarded'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('saveFailed'), true);
    }
  }

  async function submit() {
    if (issues.length) {
      setIssuesOpen(true);
      return;
    }
    const token = getToken();
    if (!token) return;
    setSubmitting(true);
    try {
      if (save !== 'saved') await persist();
      const p = await api.submitPropertyForReview(propertyId, token);
      setProperty(p);
      setMode('readonly');
      showToast(t('submitted'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('submitFailed'), true);
    } finally {
      setSubmitting(false);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="g-app">
        <div className="ob-main">
          <p className="g-alert g-alert--error">
            <Icon name="error" />
            {loadError}
          </p>
        </div>
      </div>
    );
  }

  if (mode === 'loading' || !property) {
    return (
      <div className="g-app fb">
        <div className="fb-top">
          <div className="g-skel" style={{ width: 280, height: 22 }} />
        </div>
        <div />
        <div className="fb-body">
          <div className="g-skel" style={{ borderRadius: 0 }} />
          <div />
          <div className="g-skel" style={{ borderRadius: 0 }} />
        </div>
        <div />
      </div>
    );
  }

  const location = [property.subcity, 'Addis Ababa'].filter(Boolean).join(', ');
  const back = `/${locale}/merchant/properties`;
  const version = property.floorPlans?.[0]?.version ?? 1;
  const draftVersion = property.draft?.version ?? version + 1;
  const priceMissing = issues.filter((i) => i.kind === 'price').length;
  const outsideCount = issues.filter((i) => i.kind === 'outside').length;
  const ago = savedAt ? Math.max(0, Math.round((now - savedAt) / 1000)) : null;
  const statusPill =
    mode === 'readonly' && !pendingReview ? (
      <span className="fb-saved fb-saved--live">{t('live')}</span>
    ) : save === 'saving' ? (
      <span className="fb-saved fb-saved--busy">
        <Icon name="progress_activity" />
        {t('save.saving')}
      </span>
    ) : save === 'error' ? (
      <button type="button" className="fb-saved fb-saved--bad" style={{ border: 0, cursor: 'pointer' }} onClick={() => void persist()} title={saveError}>
        <Icon name="error" />
        {t('save.retry')}
      </button>
    ) : save === 'dirty' ? (
      <span className="fb-saved fb-saved--busy">
        <Icon name="edit" />
        {t('save.unsaved')}
      </span>
    ) : (
      <span className="fb-saved">
        <Icon name="check_circle" />
        {ago === null ? t('save.upToDate') : ago < 60 ? t('save.savedSec', { s: ago }) : t('save.savedMin', { m: Math.round(ago / 60) })}
      </span>
    );

  const picker = mode === 'picker' && (
    <TemplatePicker
      category={property.category}
      canCancel={!!builder}
      onCancel={() => setMode(builder ? 'edit' : 'picker')}
      onCreate={applyTemplate}
    />
  );

  if (narrow && builder) {
    return (
      <MobileBuilder
        property={property}
        builder={builder}
        floor={floor}
        setFloor={setFloor}
        readOnly={readOnly}
        statusText={save === 'saved' ? (ago === null ? t('save.upToDate') : t('save.savedSec', { s: ago })) : t(`save.${save === 'error' ? 'retry' : save === 'saving' ? 'saving' : 'unsaved'}`)}
        issues={issues}
        outside={outside}
        onUpdateSpot={updateSpot}
        onAddSpot={() => place(LIBRARY.find((i) => i.id === (isDine ? 'table4' : 'double'))!)}
        onSubmit={() => void submit()}
        onStartVersion={startNewVersion}
        submitting={submitting}
        mode={mode}
        pendingReview={pendingReview}
        live={live}
      />
    );
  }

  return (
    <div className="g-app fb">
      <header className="fb-top">
        <Link href={back} className="fb-back">
          <Icon name="arrow_back" />
          <span>{t('back')}</span>
        </Link>
        <div className="fb-title">
          <h1>{t('title', { name: property.name ?? '' })}</h1>
          <span className="fb-chip fb-chip--loc">{location}</span>
          {mode !== 'picker' && live && mode === 'edit' && <span className="fb-chip">{t('version.draftChip', { version: draftVersion })}</span>}
        </div>
        <div className="fb-top__right">
          {mode === 'edit' && (
            <div className="fb-undo">
              <button type="button" onClick={undo} disabled={!past.length} aria-label={t('undo')} title={`${t('undo')} (Ctrl+Z)`}>
                <Icon name="undo" />
              </button>
              <button type="button" onClick={redo} disabled={!future.length} aria-label={t('redo')} title={`${t('redo')} (Ctrl+Y)`}>
                <Icon name="redo" />
              </button>
            </div>
          )}
          {mode !== 'picker' && statusPill}
          {mode !== 'picker' && (
            <button type="button" className="g-btn g-btn--ghost" onClick={() => setPreview((p) => !p)}>
              {preview ? (
                <>
                  <Icon name="edit" />
                  {t('exitPreview')}
                </>
              ) : (
                <>
                  <Icon name="visibility" />
                  {t('preview')}
                </>
              )}
            </button>
          )}
          {mode === 'readonly' && live && !pendingReview ? (
            <button type="button" className="g-btn" onClick={startNewVersion}>
              <Icon name="edit_note" />
              {t('version.create')}
            </button>
          ) : mode === 'edit' ? (
            <button type="button" className="g-btn" onClick={() => void submit()} disabled={submitting || pendingReview}>
              {submitting ? t('submitting') : t('submit')}
            </button>
          ) : null}
        </div>
      </header>

      {mode === 'readonly' && live && !pendingReview ? (
        <div className="fb-banner fb-banner--lock">
          <Icon name="lock" />
          <span>
            <strong>{t('readOnly.title')}</strong> {t('readOnly.body')}
          </span>
          <span className="fb-version">{t('version.published', { version })}</span>
        </div>
      ) : pendingReview ? (
        <div className="fb-banner fb-banner--ok">
          <Icon name="hourglass_top" />
          <span>{live ? t('pending.live', { version: draftVersion }) : t('pending.new')}</span>
        </div>
      ) : property.draftStatus === 'changes_requested' && property.reviewNote ? (
        <div className="fb-banner fb-banner--note">
          <Icon name="feedback" />
          <span>
            <strong>{t('returned')}</strong> {property.reviewNote}
          </span>
        </div>
      ) : issues.length && mode === 'edit' ? (
        <div className="fb-banner" style={{ position: 'relative' }}>
          <Icon name="warning" />
          <span>
            {[priceMissing ? t('issues.price', { count: priceMissing }) : '', outsideCount ? t('issues.outside', { count: outsideCount }) : '', issues.some((i) => i.kind === 'name') ? t('issues.name') : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button type="button" onClick={() => setIssuesOpen((o) => !o)}>
            {t('issues.view')}
            <Icon name="arrow_forward" />
          </button>
          {issuesOpen && (
            <div className="fb-issues" style={{ top: 34 }}>
              {issues.map((issue) => (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => {
                    const spot = builder?.spots.find((s) => s.zoneId === issue.zoneId);
                    if (spot) setFloor(spot.layout.floor ?? 0);
                    setSelection({ kind: 'spot', id: issue.zoneId });
                    setIssuesOpen(false);
                  }}
                >
                  <Icon name={issue.kind === 'price' ? 'sell' : issue.kind === 'outside' ? 'wrong_location' : 'badge'} />
                  <span>
                    <strong style={{ fontWeight: 500 }}>{issue.name || t('unnamed')}</strong> — {t(`issues.${issue.kind}One`)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div />
      )}

      <div className="fb-body">
        <Library
          readOnly={readOnly}
          isDine={isDine}
          closed={closed}
          setClosed={setClosed}
          query={query}
          setQuery={setQuery}
          onPick={(item) => place(item)}
          onDiscard={live && mode === 'edit' && property.draftStatus !== 'none' ? discardDraft : undefined}
          onTemplate={mode === 'edit' ? () => setMode('picker') : undefined}
        />

        <section className="fb-stage">
          <div className="fb-tabs" role="tablist">
            {(builder?.floors ?? [t('floors.ground')]).map((name, i) => (
              <button
                key={`${name}-${i}`}
                type="button"
                role="tab"
                aria-selected={floor === i}
                className={floor === i ? 'is-on' : ''}
                onClick={() => {
                  setFloor(i);
                  setSelection(null);
                }}
                onDoubleClick={() => void renameFloor(i)}
                title={readOnly ? undefined : t('floors.renameHint')}
              >
                {name}
              </button>
            ))}
            {!readOnly && (
              <button type="button" className="fb-addfloor" onClick={addFloor}>
                <Icon name="add" />
                {t('floors.add')}
              </button>
            )}
            <span className="fb-tabs__info">
              {t('gridInfo', { rooms: floorAreas.length, spots: floorSpots.length })}
            </span>
          </div>

          {view === '3d' || preview ? (
            <div className="fb-3d">
              {builder && (
                <IsometricFloor
                  width={builder.width}
                  depth={builder.depth}
                  rooms={floorSpots.map(
                    (s): RoomStatus => ({
                      roomId: s.zoneId,
                      zoneId: s.zoneId,
                      name: s.name,
                      price: s.price,
                      capacity: s.layout.seats,
                      status: s.isActive && !s.layout.blockedFrom ? 'available' : 'offline',
                      layout: s.layout,
                    }),
                  )}
                  selectedRoomId={selectedSpot?.zoneId}
                  onSelect={(room) => room.zoneId && setSelection({ kind: 'spot', id: room.zoneId })}
                  editable={!readOnly}
                  onMove={(room, x, z) =>
                    room.zoneId &&
                    updateSpot(room.zoneId, (s) => ({ ...s, layout: { ...s.layout, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 } }), `move3d-${room.zoneId}`)
                  }
                />
              )}
            </div>
          ) : (
            <div className="fb-scroll" ref={scrollRef} style={{ backgroundSize: `${PX_PER_M * zoom * 0.5}px ${PX_PER_M * zoom * 0.5}px` }}>
              {builder && (
                <FloorCanvas
                  builder={builder}
                  floor={floor}
                  zoom={zoom}
                  selection={selection}
                  readOnly={readOnly}
                  outside={outside}
                  onSelect={setSelection}
                  onPreview={setBuilder}
                  onCommit={(next, base) => commit(next, base)}
                  onDropItem={(itemId, x, z) => {
                    const item = LIBRARY.find((i) => i.id === itemId);
                    if (item) place(item, { x, z });
                  }}
                />
              )}
            </div>
          )}

          <div className="fb-zoom" role="toolbar" aria-label={t('zoom.label')}>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.1) * 10) / 10))} aria-label={t('zoom.out')} disabled={view === '3d'}>
              <Icon name="remove" />
            </button>
            <span className="fb-zoom__pct">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10))} aria-label={t('zoom.in')} disabled={view === '3d'}>
              <Icon name="add" />
            </button>
            <i />
            <button type="button" onClick={fit} disabled={view === '3d'}>
              <Icon name="fit_screen" />
              {t('zoom.fit')}
            </button>
            <i />
            <div className="fb-seg">
              {(['2d', '3d'] as const).map((v) => (
                <button key={v} type="button" className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
                  {v.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </section>

        <Inspector
          locale={locale}
          readOnly={readOnly}
          isDine={isDine}
          builder={builder}
          spot={selectedSpot}
          area={selectedArea}
          feature={selectedFeature}
          floorAreas={floorAreas}
          onSpot={updateSpot}
          onArea={updateArea}
          onFeature={(id, patch) => change((b) => ({ ...b, features: b.features.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))}
          onDuplicate={duplicateSelection}
          onDelete={removeSelection}
          liveLocked={mode === 'readonly' && live && !pendingReview}
        />
      </div>

      <footer className="fb-foot">
        <span>{t('copy', { year: new Date().getFullYear() })}</span>
        <b>{t('product')}</b>
      </footer>

      {picker}
      {toast && (
        <div className={`fb-toast${toast.bad ? ' fb-toast--bad' : ''}`} role="status">
          <Icon name={toast.bad ? 'error' : 'check_circle'} />
          {toast.text}
        </div>
      )}
    </div>
  );
}

// ─── Library ─────────────────────────────────────────────────────────────────

function Library({
  readOnly,
  isDine,
  closed,
  setClosed,
  query,
  setQuery,
  onPick,
  onDiscard,
  onTemplate,
}: {
  readOnly: boolean;
  isDine: boolean;
  closed: Record<string, boolean>;
  setClosed: (next: Record<string, boolean>) => void;
  query: string;
  setQuery: (q: string) => void;
  onPick: (item: LibraryItem) => void;
  onDiscard?: () => void;
  onTemplate?: () => void;
}) {
  const t = useTranslations('merchant.builder');
  const q = query.trim().toLowerCase();
  const groups = ['areas', 'spots', 'features'] as const;
  // Dining floors lead with tables, stays with beds.
  const order = (items: LibraryItem[]) =>
    isDine ? [...items.filter((i) => i.group !== 'spots' || i.layout.kind !== 'bed'), ...items.filter((i) => i.group === 'spots' && i.layout.kind === 'bed')] : items;

  return (
    <aside className="fb-lib" aria-label={t('library.title')}>
      <div className="fb-search">
        <label>
          <Icon name="search" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('library.search')} aria-label={t('library.search')} />
        </label>
      </div>
      {readOnly && (
        <p className="fb-empty-insp" style={{ padding: '14px 14px 0', textAlign: 'left', fontSize: 12.5 }}>
          <span className="fb-chip" style={{ marginBottom: 8 }}>
            <Icon name="lock" />
            {t('library.locked')}
          </span>
          <br />
          {t('library.lockedHint')}
        </p>
      )}
      {groups.map((group) => {
        const items = order(LIBRARY.filter((i) => i.group === group)).filter((i) => !q || t(`library.${i.id}`).toLowerCase().includes(q));
        if (!items.length) return null;
        const isClosed = closed[group] && !q;
        return (
          <div key={group} className={`fb-group${isClosed ? ' is-closed' : ''}`}>
            <button type="button" onClick={() => setClosed({ ...closed, [group]: !closed[group] })} aria-expanded={!isClosed}>
              {t(`library.${group}`)}
              <Icon name="expand_more" />
            </button>
            {!isClosed && (
              <div className="fb-tiles">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`fb-tile${item.id === 'plant' ? ' fb-tile--plant' : ''}`}
                    disabled={readOnly}
                    draggable={!readOnly}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/x-floor-item', item.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => onPick(item)}
                    title={t('library.addHint')}
                  >
                    <Icon name={item.icon} />
                    {t(`library.${item.id}`)}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {(onTemplate || onDiscard) && (
        <div className="fb-group" style={{ display: 'grid', gap: 6, paddingBottom: 16 }}>
          {onTemplate && (
            <button type="button" className="g-btn g-btn--ghost g-btn--sm" style={{ all: 'revert', height: 30 } as React.CSSProperties} onClick={onTemplate}>
              {t('library.template')}
            </button>
          )}
          {onDiscard && (
            <button type="button" className="g-btn g-btn--link g-btn--sm" onClick={onDiscard} style={{ color: 'var(--g-danger)' }}>
              {t('version.discard')}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}

// ─── Inspector ───────────────────────────────────────────────────────────────

function Inspector({
  locale,
  readOnly,
  isDine,
  builder,
  spot,
  area,
  feature,
  floorAreas,
  onSpot,
  onArea,
  onFeature,
  onDuplicate,
  onDelete,
  liveLocked,
}: {
  locale: string;
  readOnly: boolean;
  isDine: boolean;
  builder: Builder | null;
  spot?: EditableSpot;
  area?: FloorArea;
  feature?: FloorFeature;
  floorAreas: FloorArea[];
  onSpot: (zoneId: string, patch: (s: EditableSpot) => EditableSpot, key?: string) => void;
  onArea: (id: string, patch: Partial<FloorArea>, key?: string) => void;
  onFeature: (id: string, patch: Partial<FloorFeature>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  liveLocked: boolean;
}) {
  const t = useTranslations('merchant.builder');
  const [blockOpen, setBlockOpen] = useState(false);

  useEffect(() => setBlockOpen(false), [spot?.zoneId]);

  const head = (label: string, title: string, icon: string) => (
    <div className="fb-insp__head">
      <div>
        <small>{label}</small>
        <strong>{title}</strong>
      </div>
      <Icon name={readOnly ? 'lock' : icon} />
    </div>
  );

  let body: React.ReactNode;
  let title: React.ReactNode;
  if (spot) {
    const kind = spotKind(spot.layout);
    const max = kind === 'bed' ? 2 : 12;
    const shortName = spot.layout.area && spot.name.startsWith(`${spot.layout.area} · `) ? spot.name.slice(spot.layout.area.length + 3) : spot.name;
    title = head(t('insp.spot'), spot.layout.area && !spot.name.startsWith(spot.layout.area) ? `${spot.layout.area} · ${spot.name}` : spot.name, kind === 'bed' ? 'bed' : 'table_restaurant');
    const blocked = spot.layout.blockedFrom && spot.layout.blockedUntil;
    body = (
      <>
        <div>
          <label className="fb-lbl" htmlFor="insp-name">
            {t('insp.name')}
          </label>
          <input
            id="insp-name"
            className="g-input"
            value={shortName}
            disabled={readOnly}
            onChange={(e) => {
              const prefix = spot.layout.area && spot.name.startsWith(`${spot.layout.area} · `) ? `${spot.layout.area} · ` : '';
              onSpot(spot.zoneId, (s) => ({ ...s, name: prefix + e.target.value }), `name-${spot.zoneId}`);
            }}
          />
        </div>
        <div>
          <label className="fb-lbl" htmlFor="insp-area">
            {t('insp.area')}
          </label>
          <select
            id="insp-area"
            className="g-select"
            value={spot.layout.area ?? ''}
            disabled={readOnly}
            onChange={(e) => {
              const target = floorAreas.find((a) => a.name === e.target.value);
              onSpot(spot.zoneId, (s) => {
                const layout = { ...s.layout };
                if (target) {
                  layout.area = target.name;
                  // Move it into the chosen area if it is not there yet.
                  if (Math.abs(layout.x - target.x) > target.width / 2 || Math.abs(layout.z - target.z) > target.depth / 2) {
                    layout.x = target.x;
                    layout.z = target.z;
                  }
                } else delete layout.area;
                return { ...s, layout };
              });
            }}
          >
            <option value="">{t('insp.noArea')}</option>
            {floorAreas.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="fb-lbl">{kind === 'bed' ? t('insp.capacity') : t('insp.seats')}</span>
          <div className="fb-step">
            <button
              type="button"
              disabled={readOnly || spot.layout.seats <= 1}
              aria-label={t('insp.less')}
              onClick={() => onSpot(spot.zoneId, (s) => ({ ...s, layout: { ...s.layout, seats: Math.max(1, s.layout.seats - 1), ...(kind === 'bed' ? { shape: 'single' as const } : {}) } }))}
            >
              <Icon name="remove" />
            </button>
            <span>{t('guests', { count: spot.layout.seats })}</span>
            <button
              type="button"
              disabled={readOnly || spot.layout.seats >= max}
              aria-label={t('insp.more')}
              onClick={() => onSpot(spot.zoneId, (s) => ({ ...s, layout: { ...s.layout, seats: Math.min(max, s.layout.seats + 1), ...(kind === 'bed' ? { shape: 'double' as const } : {}) } }))}
            >
              <Icon name="add" />
            </button>
          </div>
        </div>
        <div>
          <label className="fb-lbl" htmlFor="insp-price">
            {isDine ? t('insp.priceDine') : t('insp.price')}
          </label>
          <div className="fb-money">
            <input
              id="insp-price"
              className="g-input"
              inputMode="numeric"
              disabled={readOnly}
              value={spot.price > 0 ? spot.price.toLocaleString('en-US') : ''}
              placeholder="0"
              style={spot.price > 0 ? undefined : { borderColor: 'var(--g-danger)' }}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/[^\d]/g, ''));
                onSpot(spot.zoneId, (s) => ({ ...s, price: Number.isFinite(n) ? n : 0 }), `price-${spot.zoneId}`);
              }}
            />
            <span>ETB</span>
          </div>
        </div>
        <div>
          <span className="fb-lbl">{t('insp.amenities')}</span>
          <div className="fb-amen">
            {(readOnly ? spot.amenities : AMENITIES).map((a) => (
              <button
                key={a}
                type="button"
                disabled={readOnly}
                className={spot.amenities.includes(a) ? 'is-on' : ''}
                aria-pressed={spot.amenities.includes(a)}
                onClick={() =>
                  onSpot(spot.zoneId, (s) => ({ ...s, amenities: s.amenities.includes(a) ? s.amenities.filter((x) => x !== a) : [...s.amenities, a] }))
                }
              >
                {a}
              </button>
            ))}
          </div>
        </div>
        <div className="fb-switch-row">
          <div>
            <strong>{t('insp.active')}</strong>
            <small>{spot.isActive ? t('insp.visible') : t('insp.hidden')}</small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={spot.isActive}
            aria-label={t('insp.active')}
            disabled={readOnly}
            className={`fb-switch${spot.isActive ? ' is-on' : ''}`}
            onClick={() => onSpot(spot.zoneId, (s) => ({ ...s, isActive: !s.isActive }))}
          />
        </div>
        <div className="fb-block">
          <header>
            <Icon name="event_busy" />
            {t('insp.block')}
            {!readOnly && (
              <button type="button" onClick={() => setBlockOpen((o) => !o)}>
                {blockOpen ? t('insp.done') : blocked ? t('insp.edit') : t('insp.add')}
              </button>
            )}
          </header>
          {blocked && !blockOpen && <p>{formatBlock(spot.layout.blockedFrom!, spot.layout.blockedUntil!, locale)}</p>}
          {!blocked && !blockOpen && <p>{t('insp.blockNone')}</p>}
          {blockOpen && (
            <>
              <div className="fb-block__dates">
                <input
                  type="date"
                  className="g-input"
                  aria-label={t('insp.from')}
                  value={spot.layout.blockedFrom ?? ''}
                  onChange={(e) => onSpot(spot.zoneId, (s) => ({ ...s, layout: { ...s.layout, blockedFrom: e.target.value || undefined, blockedUntil: s.layout.blockedUntil && s.layout.blockedUntil >= e.target.value ? s.layout.blockedUntil : e.target.value || undefined } }))}
                />
                <input
                  type="date"
                  className="g-input"
                  aria-label={t('insp.until')}
                  min={spot.layout.blockedFrom}
                  value={spot.layout.blockedUntil ?? ''}
                  onChange={(e) => onSpot(spot.zoneId, (s) => ({ ...s, layout: { ...s.layout, blockedUntil: e.target.value || undefined } }))}
                />
              </div>
              {blocked && (
                <button
                  type="button"
                  className="g-btn g-btn--link g-btn--sm"
                  style={{ marginTop: 6, padding: 0, height: 24 }}
                  onClick={() => {
                    onSpot(spot.zoneId, (s) => {
                      const layout = { ...s.layout };
                      delete layout.blockedFrom;
                      delete layout.blockedUntil;
                      return { ...s, layout };
                    });
                    setBlockOpen(false);
                  }}
                >
                  {t('insp.clearBlock')}
                </button>
              )}
            </>
          )}
        </div>
        {!readOnly && (
          <div>
            <span className="fb-lbl">{t('insp.rotate')}</span>
            <div className="fb-step">
              <button type="button" aria-label={t('insp.rotateLeft')} onClick={() => onSpot(spot.zoneId, (s) => ({ ...s, layout: { ...s.layout, rotation: ((s.layout.rotation ?? 0) - 90) % 360 } }))}>
                <Icon name="rotate_left" />
              </button>
              <span>{Math.round(((spot.layout.rotation ?? 0) % 360 + 360) % 360)}°</span>
              <button type="button" aria-label={t('insp.rotateRight')} onClick={() => onSpot(spot.zoneId, (s) => ({ ...s, layout: { ...s.layout, rotation: ((s.layout.rotation ?? 0) + 90) % 360 } }))}>
                <Icon name="rotate_right" />
              </button>
            </div>
          </div>
        )}
      </>
    );
  } else if (area) {
    title = head(t('insp.areaTitle'), area.name, 'crop_square');
    const spotsIn = builder?.spots.filter((s) => s.layout.area === area.name && (s.layout.floor ?? 0) === (area.floor ?? 0)).length ?? 0;
    body = (
      <>
        <div>
          <label className="fb-lbl" htmlFor="area-name">
            {t('insp.name')}
          </label>
          <input id="area-name" className="g-input" value={area.name} disabled={readOnly} onChange={(e) => onArea(area.id, { name: e.target.value }, `aname-${area.id}`)} />
        </div>
        <div>
          <label className="fb-lbl" htmlFor="area-type">
            {t('insp.type')}
          </label>
          <select id="area-type" className="g-select" value={area.type ?? 'room'} disabled={readOnly} onChange={(e) => onArea(area.id, { type: e.target.value as FloorArea['type'] })}>
            {(['room', 'hall', 'terrace', 'vip', 'bar', 'common'] as const).map((type) => (
              <option key={type} value={type}>
                {t(`areaTypes.${type}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="fb-lbl" htmlFor="area-label">
            {t('insp.tag')}
          </label>
          <input id="area-label" className="g-input" value={area.label ?? ''} placeholder={t('insp.tagPh')} disabled={readOnly} maxLength={30} onChange={(e) => onArea(area.id, { label: e.target.value || undefined }, `alabel-${area.id}`)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {(['width', 'depth'] as const).map((dim) => (
            <div key={dim}>
              <label className="fb-lbl" htmlFor={`area-${dim}`}>
                {t(`insp.${dim}`)}
              </label>
              <input
                id={`area-${dim}`}
                className="g-input"
                type="number"
                min={2}
                max={40}
                step={0.5}
                disabled={readOnly}
                value={area[dim]}
                onChange={(e) => {
                  const v = Math.max(2, Math.min(40, Number(e.target.value) || 2));
                  onArea(area.id, { [dim]: v }, `adim-${area.id}`);
                }}
              />
            </div>
          ))}
        </div>
        <p className="g-hint" style={{ margin: 0 }}>
          {t('insp.areaSpots', { count: spotsIn })}
        </p>
      </>
    );
  } else if (feature) {
    title = head(t('insp.featureTitle'), t(`features.${feature.type}`), 'category');
    body = (
      <>
        <p className="g-hint" style={{ margin: 0 }}>
          {t('insp.featureHint')}
        </p>
        {!readOnly && (
          <div>
            <span className="fb-lbl">{t('insp.rotate')}</span>
            <div className="fb-step">
              <button type="button" aria-label={t('insp.rotateLeft')} onClick={() => onFeature(feature.id, { rotation: ((feature.rotation ?? 0) - 90) % 360 })}>
                <Icon name="rotate_left" />
              </button>
              <span>{Math.round((((feature.rotation ?? 0) % 360) + 360) % 360)}°</span>
              <button type="button" aria-label={t('insp.rotateRight')} onClick={() => onFeature(feature.id, { rotation: ((feature.rotation ?? 0) + 90) % 360 })}>
                <Icon name="rotate_right" />
              </button>
            </div>
          </div>
        )}
      </>
    );
  } else {
    title = head(t('insp.nothing'), t('insp.nothingTitle'), 'touch_app');
    body = (
      <div className="fb-empty-insp">
        <Icon name="ads_click" />
        {readOnly ? t('insp.pickRead') : t('insp.pick')}
      </div>
    );
  }

  return (
    <aside className={`fb-insp${readOnly ? ' fb-locked' : ''}`} aria-label={t('insp.label')}>
      {title}
      <div className="fb-insp__body">{body}</div>
      {liveLocked ? (
        <p className="fb-locked-note">
          {t.rich('readOnly.inspector', { b: (chunks) => <strong>{chunks}</strong> })}
        </p>
      ) : (
        !readOnly &&
        (spot || area || feature) && (
          <div className="fb-insp__foot">
            <button type="button" className="fb-btn-dup" onClick={onDuplicate}>
              <Icon name="content_copy" />
              {t('insp.duplicate')}
            </button>
            <button type="button" className="fb-btn-del" onClick={onDelete}>
              <Icon name="delete" />
              {t('insp.delete')}
            </button>
          </div>
        )
      )}
    </aside>
  );
}

function formatBlock(from: string, until: string, locale: string) {
  const loc = locale === 'am' ? 'am-ET' : 'en-US';
  const a = new Date(`${from}T12:00:00Z`);
  const b = new Date(`${until}T12:00:00Z`);
  const sameMonth = a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear();
  const greg = sameMonth
    ? `${a.toLocaleDateString(loc, { month: 'short', day: 'numeric', timeZone: 'UTC' })}–${b.getUTCDate()}, ${b.getUTCFullYear()}`
    : `${a.toLocaleDateString(loc, { month: 'short', day: 'numeric', timeZone: 'UTC' })} – ${b.toLocaleDateString(loc, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`;
  return `${greg} / ${formatEthiopianRange(from, until, locale)}`;
}

// ─── Template picker ─────────────────────────────────────────────────────────

function TemplateArt({ id }: { id: BuilderTemplateId }) {
  const fill = '#f2d3bd';
  if (id === 'blank') return <Icon name="grid_4x4" />;
  return (
    <svg width="84" height="40" viewBox="0 0 84 40" aria-hidden>
      {id === 'smallHotel' &&
        [0, 1, 2].flatMap((i) => [
          <rect key={`a${i}`} x={6 + i * 25} y={4} width={21} height={12} rx={2} fill={fill} />,
          <rect key={`b${i}`} x={6 + i * 25} y={24} width={21} height={12} rx={2} fill={fill} />,
        ])}
      {id === 'smallHotel' && <rect x={6} y={18} width={71} height={4} rx={1} fill="#e8dcd4" />}
      {id === 'pension' &&
        [0, 1, 2, 3].flatMap((i) => [
          <rect key={`a${i}`} x={4 + i * 16} y={4} width={13} height={11} rx={2} fill={fill} />,
          <rect key={`b${i}`} x={4 + i * 16} y={25} width={13} height={11} rx={2} fill={fill} />,
        ])}
      {id === 'pension' && <rect x={69} y={14} width={11} height={12} rx={2} fill="#e8b996" />}
      {id === 'restaurant' &&
        [0, 1, 2].flatMap((c) => [0, 1].map((r) => <circle key={`${c}${r}`} cx={14 + c * 18} cy={12 + r * 16} r={4} fill="#e8b996" />))}
      {id === 'restaurant' && <rect x={66} y={4} width={13} height={32} rx={2} fill={fill} />}
      {id === 'cafe' && <rect x={6} y={4} width={54} height={7} rx={2} fill="#e8b996" />}
      {id === 'cafe' && [0, 1, 2].flatMap((c) => [0, 1].map((r) => <circle key={`${c}${r}`} cx={16 + c * 22} cy={20 + r * 11} r={3.5} fill="#e8b996" />))}
    </svg>
  );
}

function TemplatePicker({
  category,
  canCancel,
  onCancel,
  onCreate,
}: {
  category?: string;
  canCancel: boolean;
  onCancel: () => void;
  onCreate: (id: BuilderTemplateId, width: number, depth: number, floorName: string) => void;
}) {
  const t = useTranslations('merchant.builder');
  const [picked, setPicked] = useState<BuilderTemplateId>(category === 'dine' ? 'restaurant' : 'smallHotel');
  const [width, setWidth] = useState(TEMPLATE_SIZES[picked][0]);
  const [depth, setDepth] = useState(TEMPLATE_SIZES[picked][1]);
  const [floorName, setFloorName] = useState(t('floors.ground'));
  const dialog = useDialog();

  function pick(id: BuilderTemplateId) {
    setPicked(id);
    setWidth(TEMPLATE_SIZES[id][0]);
    setDepth(TEMPLATE_SIZES[id][1]);
  }

  async function create() {
    if (
      canCancel &&
      !(await dialog.confirm({
        icon: 'grid_view',
        title: t('templates.replaceTitle'),
        body: t('templates.replaceConfirm'),
        confirmLabel: t('templates.replaceYes'),
      }))
    )
      return;
    onCreate(picked, Math.min(60, Math.max(4, width || 4)), Math.min(60, Math.max(4, depth || 4)), floorName.trim() || t('floors.ground'));
  }

  return (
    <div className="fb-modal-back" role="dialog" aria-modal="true" aria-labelledby="tpl-title">
      <div className="fb-modal">
        <div className="fb-modal__head">
          <div>
            <h2 id="tpl-title">{t('templates.title')}</h2>
            <p>{t('templates.lead')}</p>
          </div>
          {canCancel && (
            <button type="button" className="fb-x" onClick={onCancel} aria-label={t('templates.cancel')}>
              <Icon name="close" />
            </button>
          )}
        </div>
        <div className="fb-tpls" role="radiogroup" aria-label={t('templates.title')}>
          {TEMPLATE_IDS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={picked === id} className={`fb-tpl${picked === id ? ' is-on' : ''}`} onClick={() => pick(id)}>
              {picked === id && (
                <span className="fb-tpl__tick">
                  <Icon name="check" />
                </span>
              )}
              <span className={`fb-tpl__art${id === 'blank' ? ' fb-tpl__art--blank' : ''}`}>
                <TemplateArt id={id} />
              </span>
              <strong>{t(`templates.${id}`)}</strong>
              <small>{t(`templates.${id}Sub`)}</small>
            </button>
          ))}
        </div>
        <div className="fb-dims">
          <strong>{t('templates.dims')}</strong>
          <div className="fb-dims__grid">
            <div>
              <label htmlFor="tpl-w">{t('templates.width')}</label>
              <input id="tpl-w" className="g-input" type="number" min={4} max={60} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
            </div>
            <div>
              <label htmlFor="tpl-d">{t('templates.length')}</label>
              <input id="tpl-d" className="g-input" type="number" min={4} max={60} value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
            </div>
            <div>
              <label htmlFor="tpl-f">{t('templates.floorName')}</label>
              <input id="tpl-f" className="g-input" value={floorName} maxLength={40} onChange={(e) => setFloorName(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="fb-modal__foot">
          {canCancel && (
            <button type="button" className="g-btn g-btn--ghost" onClick={onCancel}>
              {t('templates.cancel')}
            </button>
          )}
          <button type="button" className="g-btn" onClick={() => void create()}>
            {t('templates.create')} →
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Mobile simplified editor ────────────────────────────────────────────────

function MobileBuilder({
  property,
  builder,
  floor,
  setFloor,
  readOnly,
  statusText,
  issues,
  outside,
  onUpdateSpot,
  onAddSpot,
  onSubmit,
  onStartVersion,
  submitting,
  mode,
  pendingReview,
  live,
}: {
  property: MerchantPropertyDetail;
  builder: Builder;
  floor: number;
  setFloor: (n: number) => void;
  readOnly: boolean;
  statusText: string;
  issues: ReturnType<typeof findIssues>;
  outside: Set<string>;
  onUpdateSpot: (zoneId: string, patch: (s: EditableSpot) => EditableSpot, key?: string) => void;
  onAddSpot: () => void;
  onSubmit: () => void;
  onStartVersion: () => void;
  submitting: boolean;
  mode: Mode;
  pendingReview: boolean;
  live: boolean;
}) {
  const t = useTranslations('merchant.builder');
  const { locale } = useParams<{ locale: string }>();
  const [openId, setOpenId] = useState<string | null>(null);
  const [mapWidth, setMapWidth] = useState(320);
  const boxRef = useRef<HTMLDivElement>(null);
  const spots = builder.spots.filter((s) => (s.layout.floor ?? 0) === floor);
  const scale = mapWidth / (builder.width * PX_PER_M);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMapWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const firstOutside = spots.find((s) => outside.has(s.zoneId));

  return (
    <div className="g-app">
      <div className="fbm">
        <div className="fbm-top">
          <Link href={`/${locale}/merchant/properties`} className="ob-brand" aria-label={t('back')}>
            <span className="ob-brand__mark">
              <Icon name="apartment" />
            </span>
          </Link>
          <span className="fb-saved">{statusText}</span>
        </div>
        <p className="fbm-kicker">{t('product')}</p>
        <h1>{t('title', { name: property.name ?? '' })}</h1>
        <div className="fbm-floors" role="tablist">
          {builder.floors.map((name, i) => (
            <button key={`${name}-${i}`} type="button" className={floor === i ? 'is-on' : ''} onClick={() => setFloor(i)}>
              {name}
            </button>
          ))}
        </div>

        <section className="fbm-map">
          <header>
            <span>
              <Icon name="layers" />
              {t('mobile.topDown', { floor: builder.floors[floor] ?? '' })}
            </span>
          </header>
          <div className="fbm-mapbox" ref={boxRef} style={{ height: builder.depth * PX_PER_M * scale }}>
            <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: builder.width * PX_PER_M }}>
              <FloorCanvas
                builder={builder}
                floor={floor}
                zoom={1}
                selection={openId ? { kind: 'spot', id: openId } : null}
                readOnly
                outside={outside}
                onSelect={(sel) => setOpenId(sel?.kind === 'spot' ? sel.id : null)}
                onPreview={() => undefined}
                onCommit={() => undefined}
              />
            </div>
          </div>
          <div className="fbm-maphint">
            {firstOutside ? (
              <span className="g-pill g-pill--danger">
                <Icon name="warning" />
                {t('mobile.outside', { name: firstOutside.name })}
              </span>
            ) : (
              <span />
            )}
            <span>{t('mobile.tap')}</span>
          </div>
        </section>

        <div className="fbm-head">
          <h2>{t('mobile.spots', { count: spots.length })}</h2>
          {!readOnly && (
            <button type="button" onClick={onAddSpot}>
              <Icon name="add" />
              {t('mobile.addSpot')}
            </button>
          )}
        </div>
        {spots.map((s) => {
          const isOpen = openId === s.zoneId;
          const bad = outside.has(s.zoneId) || !(s.price > 0);
          return (
            <article key={s.zoneId} className={`fbm-card${isOpen ? ' is-open' : ''}${bad && !isOpen ? ' is-bad' : ''}`}>
              <div className="fbm-card__head">
                <div>
                  <strong>{s.name}</strong>
                  {bad ? (
                    <div className="fbm-tags">
                      {outside.has(s.zoneId) && (
                        <span className="g-pill g-pill--danger">
                          <Icon name="error" />
                          {t('mobile.outsideTag')}
                        </span>
                      )}
                      {!(s.price > 0) && <span className="g-pill g-pill--danger">{t('canvas.noPrice')}</span>}
                    </div>
                  ) : (
                    <small>{t('mobile.perNight', { price: s.price.toLocaleString('en-US') })}</small>
                  )}
                </div>
                <div>
                  {!bad && (
                    <span className={`g-pill ${s.isActive ? 'g-pill--live' : 'g-pill--muted'}`}>{s.isActive ? t('mobile.active') : t('mobile.off')}</span>
                  )}
                  <button type="button" className="g-btn g-btn--ghost" onClick={() => setOpenId(isOpen ? null : s.zoneId)}>
                    {isOpen ? t('insp.done') : t('insp.edit')}
                  </button>
                </div>
              </div>
              {isOpen && (
                <div className="fbm-form">
                  <div>
                    <label className="fb-lbl" htmlFor={`m-name-${s.zoneId}`}>
                      {t('insp.name')}
                    </label>
                    <input id={`m-name-${s.zoneId}`} className="g-input" value={s.name} disabled={readOnly} onChange={(e) => onUpdateSpot(s.zoneId, (x) => ({ ...x, name: e.target.value }), `name-${s.zoneId}`)} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label className="fb-lbl" htmlFor={`m-cap-${s.zoneId}`}>
                        {t('insp.capacity')}
                      </label>
                      <input
                        id={`m-cap-${s.zoneId}`}
                        className="g-input"
                        type="number"
                        min={1}
                        max={spotKind(s.layout) === 'bed' ? 2 : 12}
                        disabled={readOnly}
                        value={s.layout.seats}
                        onChange={(e) => {
                          const max = spotKind(s.layout) === 'bed' ? 2 : 12;
                          const seats = Math.max(1, Math.min(max, Number(e.target.value) || 1));
                          onUpdateSpot(s.zoneId, (x) => ({ ...x, layout: { ...x.layout, seats, ...(spotKind(x.layout) === 'bed' ? { shape: seats === 2 ? ('double' as const) : ('single' as const) } : {}) } }));
                        }}
                      />
                    </div>
                    <div>
                      <label className="fb-lbl" htmlFor={`m-price-${s.zoneId}`}>
                        {t('mobile.price')}
                      </label>
                      <input
                        id={`m-price-${s.zoneId}`}
                        className="g-input"
                        inputMode="numeric"
                        style={{ textAlign: 'right' }}
                        disabled={readOnly}
                        value={s.price > 0 ? s.price.toLocaleString('en-US') : ''}
                        onChange={(e) => onUpdateSpot(s.zoneId, (x) => ({ ...x, price: Number(e.target.value.replace(/[^\d]/g, '')) || 0 }), `price-${s.zoneId}`)}
                      />
                    </div>
                  </div>
                  <div className="fb-switch-row" style={{ borderTop: 0, paddingTop: 0 }}>
                    <strong style={{ fontSize: 15, fontWeight: 400 }}>{t('mobile.activeFor')}</strong>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={s.isActive}
                      disabled={readOnly}
                      className={`fb-switch${s.isActive ? ' is-on' : ''}`}
                      onClick={() => onUpdateSpot(s.zoneId, (x) => ({ ...x, isActive: !x.isActive }))}
                    />
                  </div>
                  {s.layout.blockedFrom && s.layout.blockedUntil && (
                    <div className="fb-block">
                      <header>
                        <Icon name="build" />
                        {t('insp.block')}
                      </header>
                      <p>{formatBlock(s.layout.blockedFrom, s.layout.blockedUntil, locale)}</p>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
        <p className="ob-foot">{t('copy', { year: new Date().getFullYear() })}</p>
      </div>
      <div className="fbm-bar">
        <Link className="g-btn g-btn--ghost" href={`/${locale}/merchant/properties`}>
          {t('mobile.done')}
        </Link>
        {mode === 'readonly' && live && !pendingReview ? (
          <button type="button" className="g-btn" onClick={onStartVersion}>
            {t('version.create')}
          </button>
        ) : (
          <button type="button" className="g-btn" onClick={onSubmit} disabled={submitting || pendingReview || readOnly || issues.length > 0}>
            {submitting ? t('submitting') : t('submit')}
          </button>
        )}
      </div>
    </div>
  );
}
