/** The guest's current 10-minute hold, so it survives a sign-out / sign-in round trip. */
export type HeldSpot = {
  lockId: string;
  roomId: string;
  expiresAt: string;
  propertyId: string;
  venue: string;
  room: string;
  /** Venue page path with its dates, e.g. /en/properties/abc?checkIn=… */
  href: string;
};

const KEY = 'ab.hold';

export function rememberHold(hold: HeldSpot) {
  try {
    localStorage.setItem(KEY, JSON.stringify(hold));
  } catch {
    /* storage full or blocked: the hold still works in this page */
  }
}

export function readHold(): HeldSpot | null {
  try {
    const hold = JSON.parse(localStorage.getItem(KEY) ?? 'null') as HeldSpot | null;
    if (!hold || Date.parse(hold.expiresAt) <= Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return hold;
  } catch {
    return null;
  }
}

export function forgetHold(lockId?: string) {
  const hold = readHold();
  if (!lockId || hold?.lockId === lockId) localStorage.removeItem(KEY);
}
