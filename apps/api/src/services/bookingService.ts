import type {
  BookingDetail,
  BookingResponse,
  BookingSummary,
  CancellationResponse,
  LockRequest,
  LockResponse,
  PaymentInitiateRequest,
  PaymentInitiateResponse,
  PropertyDetail,
  PropertySummary,
  RoomStatus,
  TokenResponse,
} from '@ethiopia-booking/api-types';
import { config } from '../config.js';
import { relField, relName } from '../lib/params.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../lib/errors.js';
import { attachLayout, blockedDuring, mapFloorPlan, readLayout } from '../lib/floorPlan.js';
import { DAY_MS, priceReservation } from '../lib/pricing.js';

export { priceReservation };
import { createAuthClient, getSupabase } from '../lib/supabase.js';

const LOCK_TTL_MS = config.lockTtlMinutes * 60 * 1000;

export async function refreshSession(refreshToken: string): Promise<TokenResponse> {
  const { data, error } = await createAuthClient().auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) throw unauthorized('Your session has ended. Sign in again.');
  return {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresIn: data.session.expires_in ?? 3600,
  };
}

export async function searchProperties(params: {
  subcity?: string;
  category?: string;
  checkIn?: string;
  checkOut?: string;
}): Promise<PropertySummary[]> {
  const supabase = getSupabase();
  let query = supabase
    .from('businesses')
    .select('id, name, category, subcity, thumbnail_url, rating, price_from, is_approved')
    .eq('is_approved', true);

  if (params.subcity) query = query.ilike('subcity', `%${params.subcity}%`);
  if (params.category) query = query.eq('category', params.category);

  const { data, error } = await query;
  if (error) throw badRequest(error.message);

  const mapRow = (row: {
    id: string;
    name: string;
    category: string;
    subcity: string;
    thumbnail_url: string | null;
    rating: number | null;
    price_from: number | null;
  }) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    subcity: row.subcity,
    thumbnailUrl: row.thumbnail_url ?? undefined,
    rating: row.rating ?? undefined,
    priceFrom: row.price_from ?? undefined,
    isLive: true,
  });

  const businesses = data ?? [];
  if (!params.checkIn || !params.checkOut) {
    return businesses.map(mapRow);
  }

  const windowStart = toStayStart(params.checkIn);
  const windowEnd = toStayEnd(params.checkOut);

  if (businesses.length === 0) return [];
  const { data: rooms } = await supabase
    .from('rooms')
    .select('id, business_id')
    .in('business_id', businesses.map((b) => b.id))
    .eq('is_active', true);
  const roomIds = (rooms ?? []).map((r) => r.id);
  if (roomIds.length === 0) return [];

  const now = new Date().toISOString();
  const [{ data: bookings }, { data: locks }] = await Promise.all([
    supabase.from('bookings').select('room_id').in('room_id', roomIds).eq('status', 'confirmed').lt('check_in', windowEnd).gt('check_out', windowStart),
    supabase
      .from('reservation_locks')
      .select('room_id')
      .in('room_id', roomIds)
      .eq('status', 'active')
      .gt('expires_at', now)
      .lt('check_in', windowEnd)
      .gt('check_out', windowStart),
  ]);
  const booked = new Set((bookings ?? []).map((r) => r.room_id));
  const held = new Set((locks ?? []).map((r) => r.room_id));
  const counts = new Map<string, { free: number; held: number }>();
  for (const room of rooms ?? []) {
    const c = counts.get(room.business_id) ?? { free: 0, held: 0 };
    if (booked.has(room.id)) {
      // fully taken for these dates
    } else if (held.has(room.id)) c.held += 1;
    else c.free += 1;
    counts.set(room.business_id, c);
  }
  return businesses
    .filter((b) => (counts.get(b.id)?.free ?? 0) > 0)
    .map((b) => ({ ...mapRow(b), freeSpots: counts.get(b.id)?.free ?? 0, heldSpots: counts.get(b.id)?.held ?? 0 }));
}

export async function getPropertyDetail(
  propertyId: string,
  checkIn?: string,
  checkOut?: string,
): Promise<PropertyDetail> {
  const supabase = getSupabase();
  const { data: business, error } = await supabase
    .from('businesses')
    .select('*')
    .eq('id', propertyId)
    .eq('is_approved', true)
    .maybeSingle();

  // Drafts and listings under review are only visible to their merchant and to admins.
  if (error || !business) throw notFound('Property not found');

  const { data: floorPlans } = await supabase
    .from('floor_plans')
    .select('*')
    .eq('business_id', propertyId);

  const { data: allRooms } = await supabase.from('rooms').select('*').eq('business_id', propertyId);

  const windowStart = checkIn ? toStayStart(checkIn) : undefined;
  const windowEnd = checkOut ? toStayEnd(checkOut) : undefined;
  const roomStatuses = await resolveRoomStatuses(propertyId, allRooms ?? [], windowStart, windowEnd);
  const plans = (floorPlans ?? []).map((plan) => mapFloorPlan(plan, roomStatuses));

  return {
    id: business.id,
    name: business.name,
    description: business.description ?? '',
    category: business.category === 'dine' ? 'dine' : 'stay',
    subcity: business.subcity ?? undefined,
    specificArea: business.specific_area ?? undefined,
    rating: business.rating == null ? undefined : Number(business.rating),
    thumbnailUrl: business.thumbnail_url ?? undefined,
    lat: business.lat ?? undefined,
    lng: business.lng ?? undefined,
    images: business.images ?? [],
    floorPlans: plans,
    cancellationPolicy: business.cancellation_policy ?? 'flexible',
  };
}

async function getOccupiedRoomIds(
  propertyId: string,
  roomIds: string[],
  windowStart: string,
  windowEnd: string,
): Promise<{ booked: Set<string>; pending: Set<string> }> {
  const supabase = getSupabase();
  const now = new Date().toISOString();

  const [{ data: bookings }, { data: locks }] = await Promise.all([
    supabase
      .from('bookings')
      .select('room_id')
      .eq('business_id', propertyId)
      .in('room_id', roomIds)
      .eq('status', 'confirmed')
      .lt('check_in', windowEnd)
      .gt('check_out', windowStart),
    supabase
      .from('reservation_locks')
      .select('room_id')
      .eq('business_id', propertyId)
      .in('room_id', roomIds)
      .eq('status', 'active')
      .gt('expires_at', now)
      .lt('check_in', windowEnd)
      .gt('check_out', windowStart),
  ]);

  return {
    booked: new Set((bookings ?? []).map((b) => b.room_id)),
    pending: new Set((locks ?? []).map((l) => l.room_id)),
  };
}

function toStayStart(date: string): string {
  return new Date(`${date}T14:00:00.000Z`).toISOString();
}

function toStayEnd(date: string): string {
  return new Date(`${date}T11:00:00.000Z`).toISOString();
}

async function resolveRoomStatuses(
  propertyId: string,
  rooms: Array<{
    id: string;
    zone_id: string;
    name: string;
    capacity: number;
    price: number;
    amenities: string[] | null;
    is_active: boolean;
    layout?: unknown;
  }>,
  windowStart?: string,
  windowEnd?: string,
): Promise<RoomStatus[]> {
  const supabase = getSupabase();
  const roomIds = rooms.map((r) => r.id);
  if (roomIds.length === 0) return [];

  const now = new Date().toISOString();
  const start = windowStart ?? now;
  const end = windowEnd ?? now;

  const { booked, pending } = await getOccupiedRoomIds(propertyId, roomIds, start, end);

  return rooms.map((room) => ({
    roomId: room.id,
    zoneId: room.zone_id,
    name: room.name,
    capacity: room.capacity,
    price: Number(room.price),
    amenities: room.amenities ?? [],
    status: !room.is_active || blockedDuring(readLayout(room.layout), start, end === start ? new Date(Date.parse(end) + 1).toISOString() : end)
      ? 'offline'
      : booked.has(room.id)
        ? 'booked'
        : pending.has(room.id)
          ? 'pending'
          : 'available',
    ...attachLayout(room.layout),
  }));
}

export async function createLock(userId: string, body: LockRequest): Promise<LockResponse> {
  const supabase = getSupabase();
  const start = Date.parse(body.checkIn);
  const end = Date.parse(body.checkOut);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) throw badRequest('Check-out must be after check-in');
  if (end < Date.now()) throw badRequest('These dates are in the past');
  if (end - start > 60 * DAY_MS) throw badRequest('Stays are limited to 60 nights');

  // Named FK: floor_activity also links rooms and businesses, which makes a bare businesses(...) embed ambiguous.
  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select('id, business_id, capacity, is_active, layout, businesses!rooms_business_id_fkey(is_approved)')
    .eq('id', body.roomId)
    .maybeSingle();
  if (roomError) throw new Error(`Room lookup failed: ${roomError.message}`);
  if (!room || room.business_id !== body.propertyId) throw notFound('Room not found');
  if (relField(room.businesses, 'is_approved') !== 'true') throw notFound('Room not found');
  if (!room.is_active) throw conflict('This spot is not bookable right now');
  if (blockedDuring(readLayout(room.layout), body.checkIn, body.checkOut)) {
    throw conflict('This spot is closed for maintenance on these dates');
  }
  if ((body.guests ?? 1) > (room.capacity ?? 1)) throw badRequest(`This spot takes at most ${room.capacity} guest(s)`);

  const now = new Date().toISOString();
  // Overlap means: existing start < requested end AND existing end > requested start.
  const { data: conflicts } = await supabase
    .from('bookings')
    .select('id')
    .eq('room_id', body.roomId)
    .eq('status', 'confirmed')
    .lt('check_in', body.checkOut)
    .gt('check_out', body.checkIn)
    .limit(1);
  if (conflicts?.length) throw conflict('Room is already booked for the selected dates');

  const { data: activeLocks } = await supabase
    .from('reservation_locks')
    .select('id, user_id')
    .eq('room_id', body.roomId)
    .eq('status', 'active')
    .gt('expires_at', now)
    .lt('check_in', body.checkOut)
    .gt('check_out', body.checkIn);
  if (activeLocks?.some((lock) => lock.user_id !== userId)) throw conflict('Someone else is booking this spot right now');

  // A guest holds at most one lock per spot: retrying replaces the previous hold.
  const own = (activeLocks ?? []).filter((lock) => lock.user_id === userId).map((lock) => lock.id);
  if (own.length) await supabase.from('reservation_locks').update({ status: 'released' }).in('id', own);

  const expiresAt = new Date(Date.now() + LOCK_TTL_MS).toISOString();
  const { data, error } = await supabase
    .from('reservation_locks')
    .insert({
      business_id: body.propertyId,
      room_id: body.roomId,
      user_id: userId,
      check_in: body.checkIn,
      check_out: body.checkOut,
      guests: body.guests ?? 1,
      expires_at: expiresAt,
      status: 'active',
    })
    .select('id, expires_at, status')
    .single();

  if (error) throw badRequest(error.message);

  return {
    lockId: data.id,
    expiresAt: data.expires_at,
    status: data.status,
  };
}

export async function getLock(lockId: string, userId?: string): Promise<LockResponse> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('reservation_locks')
    .select('id, expires_at, status, user_id')
    .eq('id', lockId)
    .single();

  if (error || !data) throw notFound('Lock not found');
  if (userId && data.user_id !== userId) throw forbidden('Not your lock');

  return { lockId: data.id, expiresAt: data.expires_at, status: data.status };
}

export async function releaseLock(lockId: string, userId: string): Promise<void> {
  const supabase = getSupabase();
  const lock = await getLock(lockId, userId);
  if (lock.status !== 'active') return;

  const { error } = await supabase
    .from('reservation_locks')
    .update({ status: 'released' })
    .eq('id', lockId);

  if (error) throw badRequest(error.message);
}

export async function initiatePayment(
  userId: string,
  body: PaymentInitiateRequest,
): Promise<PaymentInitiateResponse> {
  const supabase = getSupabase();
  const { data: lock } = await supabase
    .from('reservation_locks')
    .select('id, user_id, status, expires_at, check_in, check_out, rooms(price), businesses(category)')
    .eq('id', body.lockId)
    .maybeSingle();

  if (!lock) throw notFound('Lock not found');
  if (lock.user_id !== userId) throw forbidden('Not your lock');
  if (lock.status !== 'active' || new Date(lock.expires_at) < new Date()) {
    throw conflict('Your hold on this spot has ended. Select it again to continue.');
  }

  const price = priceReservation(
    Number(relField(lock.rooms, 'price') || 0),
    String(relField(lock.businesses, 'category') || 'stay'),
    lock.check_in,
    lock.check_out,
  );

  const instructions: Record<string, string> = {
    telebirr: 'Placeholder: Telebirr push notification would appear on your phone.',
    mpesa: 'Placeholder: M-Pesa STK push would be sent to your number.',
    ethiopay: 'Placeholder: EthioPay bank transfer instructions would display here.',
    card: 'Placeholder: You would be redirected to a secure card checkout page.',
  };

  const { data, error } = await supabase
    .from('payments')
    .insert({
      lock_id: body.lockId,
      user_id: userId,
      payment_method: body.paymentMethod,
      amount: price.total,
      currency: 'ETB',
      status: 'pending',
      mode: config.paymentMockEnabled ? 'mock' : 'live',
    })
    .select('id')
    .single();

  if (error) throw badRequest(error.message);

  return {
    paymentId: data.id,
    instructions: instructions[body.paymentMethod],
    mode: config.paymentMockEnabled ? 'mock' : 'live',
    amount: price.total,
    breakdown: price,
  };
}

export async function mockConfirmPayment(
  userId: string,
  paymentId: string,
  outcome: 'success' | 'failed',
): Promise<{ paymentId: string; status: 'completed' | 'failed' }> {
  if (!config.paymentMockEnabled) {
    throw forbidden('Mock payments are disabled');
  }

  const supabase = getSupabase();
  const { data: payment, error } = await supabase
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .eq('user_id', userId)
    .single();

  if (error || !payment) throw notFound('Payment not found');
  if (payment.status !== 'pending') throw conflict(`This payment is already ${payment.status}`);

  const status = outcome === 'success' ? 'completed' : 'failed';
  // Only a pending payment moves on, so a replayed confirmation cannot book twice.
  const { data: moved } = await supabase
    .from('payments')
    .update({ status })
    .eq('id', paymentId)
    .eq('status', 'pending')
    .select('id');
  if (!moved?.length) throw conflict('This payment was already processed');

  if (outcome === 'success') {
    await confirmBookingFromLock(userId, payment.lock_id, paymentId);
  }

  return { paymentId, status };
}

export async function confirmBooking(
  userId: string,
  lockId: string,
  paymentId: string,
): Promise<BookingResponse> {
  const supabase = getSupabase();
  const { data: payment } = await supabase
    .from('payments')
    .select('status')
    .eq('id', paymentId)
    .eq('user_id', userId)
    .single();

  if (!payment || payment.status !== 'completed') {
    throw badRequest('Payment is not completed');
  }

  return confirmBookingFromLock(userId, lockId, paymentId);
}

async function confirmBookingFromLock(
  userId: string,
  lockId: string,
  paymentId: string,
): Promise<BookingResponse> {
  const supabase = getSupabase();
  const { data: lock, error: lockError } = await supabase
    .from('reservation_locks')
    .select('*, rooms(*)')
    .eq('id', lockId)
    .eq('user_id', userId)
    .single();

  if (lockError || !lock) throw notFound('Lock not found');
  if (lock.status !== 'active') throw conflict('Lock is not active');
  if (new Date(lock.expires_at) < new Date()) throw conflict('Lock has expired');

  // Re-check at the last moment; the bookings_no_overlap constraint is the final guard.
  const { data: clash } = await supabase
    .from('bookings')
    .select('id')
    .eq('room_id', lock.room_id)
    .eq('status', 'confirmed')
    .lt('check_in', lock.check_out)
    .gt('check_out', lock.check_in)
    .limit(1);
  if (clash?.length) throw conflict('This spot was booked by someone else for these dates');

  const { data: booking, error } = await supabase
    .from('bookings')
    .insert({
      business_id: lock.business_id,
      room_id: lock.room_id,
      user_id: userId,
      check_in: lock.check_in,
      check_out: lock.check_out,
      guests: lock.guests,
      status: 'confirmed',
      payment_id: paymentId,
    })
    .select('id, check_in, check_out, status')
    .single();

  if (error) {
    if (error.code === '23P01') throw conflict('This spot was booked by someone else for these dates');
    if (error.code === '23505') throw conflict('This payment already confirmed a booking');
    throw badRequest(error.message);
  }

  await supabase.from('reservation_locks').update({ status: 'used' }).eq('id', lockId);

  const room = lock.rooms;
  return {
    bookingId: booking.id,
    status: booking.status,
    checkIn: booking.check_in,
    checkOut: booking.check_out,
    room: {
      roomId: room.id,
      zoneId: room.zone_id,
      name: room.name,
      capacity: room.capacity,
      price: Number(room.price),
      status: 'booked',
      amenities: room.amenities ?? [],
    },
  };
}

export async function listBookings(
  userId: string,
  status?: 'upcoming' | 'past' | 'cancelled',
): Promise<BookingSummary[]> {
  const supabase = getSupabase();
  let query = supabase
    .from('bookings')
    .select(
      'id, check_in, check_out, status, business_id, businesses(name, category, subcity, thumbnail_url, cancellation_policy), rooms(name), payments(amount, payment_method)',
    )
    .eq('user_id', userId)
    .order('check_in', { ascending: false });

  if (status === 'cancelled') query = query.eq('status', 'cancelled');
  if (status === 'upcoming') query = query.eq('status', 'confirmed').gte('check_out', new Date().toISOString());
  if (status === 'past') query = query.eq('status', 'confirmed').lt('check_out', new Date().toISOString());

  const { data, error } = await query;
  if (error) throw badRequest(error.message);

  return (data ?? []).map((row) => bookingSummaryFromRow(row));
}

type BookingRow = {
  id: string;
  check_in: string;
  check_out: string;
  status: string;
  business_id: string;
  businesses: unknown;
  rooms: unknown;
  payments: unknown;
};

function bookingSummaryFromRow(row: BookingRow): BookingSummary {
  const policy = relField(row.businesses, 'cancellation_policy');
  const amount = relField(row.payments, 'amount');
  return {
    bookingId: row.id,
    propertyId: row.business_id,
    propertyName: relName(row.businesses),
    roomName: relName(row.rooms),
    checkIn: row.check_in,
    checkOut: row.check_out,
    status: row.status,
    category: relField(row.businesses, 'category') === 'dine' ? 'dine' : 'stay',
    subcity: relField(row.businesses, 'subcity') || undefined,
    thumbnailUrl: relField(row.businesses, 'thumbnail_url') || undefined,
    amount: amount ? Number(amount) : undefined,
    paymentMethod: relField(row.payments, 'payment_method') || undefined,
    cancellationPolicy: policy === 'moderate' || policy === 'non_refundable' ? policy : 'flexible',
  };
}

export async function getBookingDetail(userId: string, bookingId: string): Promise<BookingDetail> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('bookings')
    .select(
      'id, check_in, check_out, status, business_id, businesses(name, category, subcity, specific_area, thumbnail_url, cancellation_policy, lat, lng), rooms(name, capacity, price, layout), payments(status, amount, payment_method)',
    )
    .eq('id', bookingId)
    .eq('user_id', userId)
    .single();

  if (error || !data) throw notFound('Booking not found');

  const summary = bookingSummaryFromRow(data);
  const room = (Array.isArray(data.rooms) ? data.rooms[0] : data.rooms) as
    | { capacity?: number; price?: number; layout?: { area?: string } | null }
    | null;
  const business = (Array.isArray(data.businesses) ? data.businesses[0] : data.businesses) as
    | { specific_area?: string | null; lat?: number | null; lng?: number | null }
    | null;
  const breakdown = priceReservation(Number(room?.price ?? 0), summary.category ?? 'stay', data.check_in, data.check_out);

  return {
    ...summary,
    paymentStatus: relField(data.payments, 'status') || 'unknown',
    refundStatus: data.status === 'cancelled' ? 'processed' : 'none',
    roomCapacity: room?.capacity ?? undefined,
    area: room?.layout?.area || undefined,
    specificArea: business?.specific_area ?? undefined,
    lat: business?.lat ?? undefined,
    lng: business?.lng ?? undefined,
    // The amount actually paid is the truth; the breakdown explains it from the room's current rate.
    breakdown: summary.amount && summary.amount !== breakdown.total ? undefined : breakdown,
  };
}

export async function cancelBooking(userId: string, bookingId: string): Promise<CancellationResponse> {
  const supabase = getSupabase();
  const { data: booking, error } = await supabase
    .from('bookings')
    .select('*, businesses(cancellation_policy), payments(amount, payment_method)')
    .eq('id', bookingId)
    .eq('user_id', userId)
    .single();

  if (error || !booking) throw notFound('Booking not found');
  if (booking.status === 'cancelled') throw conflict('Booking already cancelled');
  if (new Date(booking.check_in).getTime() <= Date.now()) {
    throw conflict('This booking has already started and can no longer be cancelled online');
  }

  const policy = relField(booking.businesses, 'cancellation_policy') || 'flexible';
  const amount = Number(relField(booking.payments, 'amount') || 0);
  const hoursUntilCheckIn = (new Date(booking.check_in).getTime() - Date.now()) / (1000 * 60 * 60);

  let refundAmount = 0;
  if (policy === 'flexible' && hoursUntilCheckIn >= 24) refundAmount = Math.max(amount - 10, 0);
  else if (policy === 'moderate' && hoursUntilCheckIn >= 24) refundAmount = amount * 0.5;

  const { data: cancelled } = await supabase
    .from('bookings')
    .update({ status: 'cancelled' })
    .eq('id', bookingId)
    .eq('status', 'confirmed')
    .select('id');
  if (!cancelled?.length) throw conflict('Booking already cancelled');

  return {
    bookingId,
    refundAmount,
    refundMethod: 'wallet_placeholder',
  };
}

export async function expireStaleLocks(): Promise<number> {
  const supabase = getSupabase();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('reservation_locks')
    .update({ status: 'expired' })
    .eq('status', 'active')
    .lt('expires_at', now)
    .select('id');

  if (error) {
    console.error('[lock-expiry]', error.message);
    return 0;
  }

  return data?.length ?? 0;
}

export async function paymentCallback(_gateway: string, _body: unknown): Promise<void> {
  // Placeholder until real gateway webhooks are integrated
}
