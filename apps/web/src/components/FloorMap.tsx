'use client';

import type { RoomStatus } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

const STATUS_COLORS: Record<string, string> = {
  available: '#1e293b',
  booked: '#ef4444',
  pending: '#eab308',
  offline: '#9ca3af',
};

const SELECTED_FILL = 'rgba(56, 189, 248, 0.2)';
const SELECTED_STROKE = '#38bdf8';

interface FloorMapProps {
  svgContent: string;
  rooms: RoomStatus[];
  selectedRoomId?: string;
  onRoomSelect?: (room: RoomStatus) => void;
}

export function FloorMap({ svgContent, rooms, selectedRoomId, onRoomSelect }: FloorMapProps) {
  const t = useTranslations('property');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = svgContent;
    const svg = container.querySelector('svg');
    if (!svg) return;

    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Interactive floor plan');

    for (const room of rooms) {
      if (!room.zoneId) continue;
      const el = svg.querySelector(`#${CSS.escape(room.zoneId)}`);
      if (!el) continue;

      const isSelected = room.roomId === selectedRoomId;
      const statusColor = STATUS_COLORS[room.status ?? 'offline'] ?? STATUS_COLORS.offline;

      if (isSelected) {
        el.setAttribute('fill', SELECTED_FILL);
        el.setAttribute('stroke', SELECTED_STROKE);
        el.setAttribute('stroke-width', '2');
        el.setAttribute('filter', 'drop-shadow(0 0 15px rgba(56, 189, 248, 0.4))');
      } else {
        el.setAttribute('fill', statusColor);
        el.setAttribute('stroke', 'rgba(255,255,255,0.1)');
        el.setAttribute('stroke-width', '1');
        el.removeAttribute('filter');
      }

      el.setAttribute('style', 'cursor: pointer; transition: fill 0.25s ease, filter 0.25s ease, stroke 0.25s ease');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', room.status === 'available' ? '0' : '-1');
      el.setAttribute('aria-label', `${room.name} — ${room.status}`);

      const onClick = () => {
        if (room.status === 'available' && onRoomSelect) onRoomSelect(room);
      };

      el.addEventListener('click', onClick);
      el.addEventListener('keydown', (e) => {
        if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
          e.preventDefault();
          onClick();
        }
      });
    }
  }, [svgContent, rooms, selectedRoomId, onRoomSelect]);

  return (
    <div>
      <div ref={containerRef} className="floor-map-wrap" />
      <div className="floor-legend" role="list" aria-label="Room status legend">
        {(['available', 'booked', 'pending', 'offline'] as const).map((status) => (
          <span key={status} className="floor-legend__item" role="listitem">
            <span
              className="floor-legend__swatch"
              style={{
                background:
                  status === 'available'
                    ? '#22c55e'
                    : status === 'booked'
                      ? '#ef4444'
                      : status === 'pending'
                        ? '#eab308'
                        : '#9ca3af',
              }}
            />
            {t(status)}
          </span>
        ))}
      </div>
    </div>
  );
}
