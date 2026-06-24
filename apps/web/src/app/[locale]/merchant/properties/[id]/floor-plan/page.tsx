'use client';

import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { MerchantPropertyDetail } from '@ethiopia-booking/api-types';
import { FloorMap } from '@/components/FloorMap';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';

const DEFAULT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect id="room-101" x="20" y="20" width="160" height="160" fill="#22c55e" rx="8"/><text x="100" y="105" text-anchor="middle" fill="white" font-size="14">101</text><rect id="room-102" x="220" y="20" width="160" height="160" fill="#22c55e" rx="8"/><text x="300" y="105" text-anchor="middle" fill="white" font-size="14">102</text></svg>';

export default function FloorPlanManagerPage() {
  const t = useTranslations('merchant.floorPlan');
  const { id } = useParams<{ locale: string; id: string }>();
  const [property, setProperty] = useState<MerchantPropertyDetail | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [roomName, setRoomName] = useState('');
  const [capacity, setCapacity] = useState(2);
  const [price, setPrice] = useState(3500);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = getToken();
    if (!token || !id) return;
    api.getMerchantProperty(id, token).then((p) => {
      setProperty(p);
      const first = p.rooms?.[0];
      if (first) {
        setSelectedZone(first.zoneId ?? null);
        setRoomName(first.name ?? '');
        setCapacity(first.capacity ?? 2);
        setPrice(first.price ?? 3500);
      }
    }).catch(console.error);
  }, [id]);

  const svg = property?.floorPlans?.[0]?.svgContent ?? DEFAULT_SVG;
  const rooms = property?.rooms ?? [];

  function selectRoom(zoneId: string) {
    setSelectedZone(zoneId);
    const room = rooms.find((r) => r.zoneId === zoneId);
    if (room) {
      setRoomName(room.name ?? '');
      setCapacity(room.capacity ?? 2);
      setPrice(room.price ?? 3500);
    } else {
      setRoomName(`Room ${zoneId.replace('room-', '')}`);
      setCapacity(2);
      setPrice(3500);
    }
  }

  async function saveFloorPlan() {
    const token = getToken();
    if (!token || !id || !selectedZone) return;
    setSaving(true);
    setError('');
    try {
      const updatedRooms = [...rooms.filter((r) => r.zoneId !== selectedZone)];
      updatedRooms.push({
        roomId: rooms.find((r) => r.zoneId === selectedZone)?.roomId ?? crypto.randomUUID(),
        zoneId: selectedZone,
        name: roomName,
        capacity,
        price,
        amenities: ['WiFi', 'AC'],
        status: 'available',
      });

      const saved = await api.upsertFloorPlan(
        id,
        {
          svgContent: svg,
          planName: 'Main Floor',
          rooms: updatedRooms.map((r) => ({
            zoneId: r.zoneId!,
            name: r.name!,
            capacity: r.capacity,
            price: r.price!,
            amenities: r.amenities,
            isActive: r.status !== 'offline',
          })),
        },
        token,
      );
      setProperty(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <MerchantLayout title={t('title')} breadcrumb={t('breadcrumb')}>
      <div className="merchant-floor-layout">
        <section className="card merchant-floor-canvas">
          <div className="merchant-floor-canvas__toolbar">
            <select className="select" style={{ width: 'auto' }}>
              <option>Main Floor</option>
            </select>
          </div>

          <div className="merchant-floor-canvas__map">
            <FloorMap
              svgContent={svg}
              rooms={rooms}
              selectedRoomId={rooms.find((r) => r.zoneId === selectedZone)?.roomId}
              onRoomSelect={(room) => selectRoom(room.zoneId ?? '')}
            />
          </div>
        </section>

        <aside className="card merchant-floor-panel">
          <p className="section-label">{t('zoneMapping')}</p>
          {['room-101', 'room-102'].map((zoneId) => {
            const mapped = rooms.some((r) => r.zoneId === zoneId);
            return (
              <div key={zoneId} className={`alert ${mapped ? 'alert--success' : 'alert--error'} mb-1`}>
                <strong>{zoneId}</strong> — {mapped ? t('mapped') : t('unmapped')}
                <button type="button" className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={() => selectRoom(zoneId)}>
                  {t('fix')}
                </button>
              </div>
            );
          })}

          <h3 className="mt-2">{t('roomDetails')}</h3>
          <p className="text-muted">{selectedZone ?? '—'}</p>

          <div className="field mt-1">
            <label>Name</label>
            <input className="input" value={roomName} onChange={(e) => setRoomName(e.target.value)} />
          </div>
          <div className="field mt-1">
            <label>{t('capacity')}</label>
            <input className="input" type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
          </div>
          <div className="field mt-1">
            <label>{t('price')}</label>
            <input className="input" type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
          </div>

          {error && <div className="alert alert--error mt-1">{error}</div>}

          <div className="merchant-floor-panel__actions mt-2">
            <button type="button" className="btn" disabled={saving || !selectedZone} onClick={() => void saveFloorPlan()}>
              {saving ? '…' : t('save')}
            </button>
          </div>
        </aside>
      </div>
    </MerchantLayout>
  );
}
