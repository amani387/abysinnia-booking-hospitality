'use client';

import { useEffect, useState } from 'react';

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

interface LockCountdownProps {
  expiresAt: string;
  onExpired?: () => void;
  inline?: boolean;
}

export function LockCountdown({ expiresAt, onExpired, inline }: LockCountdownProps) {
  const [remaining, setRemaining] = useState(() =>
    formatRemaining(new Date(expiresAt).getTime() - Date.now()),
  );
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const tick = () => {
      const ms = new Date(expiresAt).getTime() - Date.now();
      if (ms <= 0) {
        setRemaining('0:00');
        if (!expired) {
          setExpired(true);
          onExpired?.();
        }
        return;
      }
      setRemaining(formatRemaining(ms));
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt, expired, onExpired]);

  if (inline) {
    return (
      <span role="timer" aria-live="polite">
        {expired ? 'Time expired — select room again.' : `Room held for ${remaining}. Finish your booking before time expires.`}
      </span>
    );
  }

  return (
    <div className={`lock-countdown${expired ? ' lock-countdown--expired' : ''}`} role="timer" aria-live="polite">
      <span className="lock-countdown__label">{expired ? 'Lock expired' : 'Room held for'}</span>
      <span className="lock-countdown__time">{remaining}</span>
    </div>
  );
}
