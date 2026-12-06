'use client';

import type { FloorPlan, RoomStatus } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { shortName, spotKind } from './tableLayout';
import './dine-floor.css';

/** Spots in the rail, grouped by area in first-seen order. Spots with no area come first, ungrouped. */
function groupByArea(rooms: RoomStatus[]): Array<{ area: string | null; rooms: RoomStatus[] }> {
  const groups = new Map<string | null, RoomStatus[]>();
  for (const room of rooms) {
    const area = room.layout?.area?.trim() || null;
    groups.set(area, [...(groups.get(area) ?? []), room]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? -1 : b === null ? 1 : 0))
    .map(([area, list]) => ({ area, rooms: list }));
}

const IsometricFloor = dynamic(
  () => import('./IsometricFloor').then((mod) => mod.IsometricFloor),
  { ssr: false, loading: () => <div className="dine-floor__loading" /> },
);

const SWATCH: Record<string, string> = {
  available: '#3b82f6',
  booked: '#ef4444',
  pending: '#eab308',
};

type DineFloorViewProps = {
  locale: string;
  propertyName: string;
  plan: FloorPlan;
  rooms: RoomStatus[];
  selectedRoom: RoomStatus | null;
  checkInDate: string;
  checkOutDate: string;
  error: string;
  booking: boolean;
  isLoggedIn: boolean;
  onSelect: (room: RoomStatus) => void;
  onBook: () => void;
};

export function DineFloorView({
  locale,
  propertyName,
  plan,
  rooms,
  selectedRoom,
  checkInDate,
  checkOutDate,
  error,
  booking,
  isLoggedIn,
  onSelect,
  onBook,
}: DineFloorViewProps) {
  const t = useTranslations('property');
  const tables = rooms.filter((room) => room.layout);
  const seats = selectedRoom?.layout?.seats ?? selectedRoom?.capacity;
  // A floor with any bed reads as a stay floor ("Select a free bed"); otherwise it is a dine floor.
  const floorKind = tables.some((room) => spotKind(room.layout) === 'bed') ? 'bed' : 'table';
  const selectedKind = selectedRoom ? spotKind(selectedRoom.layout) : floorKind;
  const groups = groupByArea(tables);

  return (
    <div className="dine-floor-page">
      <aside className="dine-rail">
        <Link href={`/${locale}`} className="dine-back">
          ← {t('back')}
        </Link>
        <div>
          <div className="dine-property">{propertyName}</div>
          <div className="dine-live">
            <span className="dine-live__dot" />
            {t('live')}
          </div>
        </div>
        <ul className="dine-legend">
          {(['available', 'booked', 'pending'] as const).map((status) => (
            <li key={status}>
              <span className="dine-swatch" style={{ background: SWATCH[status] }} />
              {t(status)}
            </li>
          ))}
        </ul>
        {groups.map((group) => (
          <div key={group.area ?? ''}>
            {group.area && <p className="dine-area-heading">{group.area}</p>}
            <ul className="dine-table-list">
              {group.rooms.map((room) => (
                <li key={room.roomId}>
                  <button
                    type="button"
                    disabled={room.status !== 'available'}
                    aria-current={room.roomId === selectedRoom?.roomId}
                    onClick={() => onSelect(room)}
                  >
                    {group.area ? shortName(room.name ?? '', group.area) : room.name}
                    <span className="dine-card__meta">
                      {' · '}
                      {t('spotDetails', { kind: spotKind(room.layout), count: room.layout?.seats ?? room.capacity ?? 0 })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>

      <div className="dine-stage">
        <IsometricFloor
          width={plan.width ?? 11}
          depth={plan.depth ?? 8}
          rooms={tables}
          selectedRoomId={selectedRoom?.roomId}
          onSelect={onSelect}
        />
      </div>

      <aside className="dine-card-wrap">
        {selectedRoom ? (
          <div className="dine-card">
            <span className="badge badge--available">{t(selectedRoom.status ?? 'available')}</span>
            <h2>{selectedRoom.name}</h2>
            <p className="dine-card__meta">
              {t('spotDetails', { kind: selectedKind, count: seats ?? 0 })}
              {selectedRoom.layout?.area && !selectedRoom.name?.startsWith(selectedRoom.layout.area) && ` · ${selectedRoom.layout.area}`}
            </p>
            <p className="dine-card__price">
              {selectedRoom.price?.toLocaleString()} <small>ETB</small>
            </p>
            <div className="field">
              <label>{selectedKind === 'bed' ? t('dates') : t('reserveWindow')}</label>
              <input className="input" type="text" readOnly value={`${checkInDate} → ${checkOutDate}`} />
            </div>
            {error && <div className="alert alert--error mt-1">{error}</div>}
            {!isLoggedIn && (
              <div className="alert alert--warn mt-1">
                <Link href={`/${locale}/login`}>{t('loginToBook', { kind: selectedKind })}</Link>
              </div>
            )}
            <button
              className="btn btn--block mt-2"
              type="button"
              onClick={onBook}
              disabled={booking || selectedRoom.status !== 'available'}
            >
              {booking ? t('locking') : t('bookSpot', { kind: selectedKind })}
            </button>
          </div>
        ) : (
          <div className="dine-card">
            <h2>{t('selectSpot', { kind: floorKind })}</h2>
            <p className="dine-card__empty">{t('tapSpot', { kind: floorKind })}</p>
          </div>
        )}
      </aside>
    </div>
  );
}
